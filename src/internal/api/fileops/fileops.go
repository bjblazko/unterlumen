package fileops

import (
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"huepattl.de/unterlumen/internal/library"
	"huepattl.de/unterlumen/internal/media"
	"huepattl.de/unterlumen/internal/pathguard"
	"huepattl.de/unterlumen/internal/spelling"
)

type fileOpRequest struct {
	Files       []string `json:"files"`
	Destination string   `json:"destination"`
}

type fileOpResult struct {
	File    string `json:"file"`
	Success bool   `json:"success"`
	Error   string `json:"error,omitempty"`
}

type fileOpResponse struct {
	Results  []fileOpResult `json:"results"`
	IndexJob string         `json:"indexJob,omitempty"` // the job adding the files to their library's index
}

// Handle registers all file-operation routes on mux.
func Handle(mux *http.ServeMux, root string, cache *media.ScanCache, libMgr *library.Manager) {
	mux.HandleFunc("/api/copy", handleCopy(root, cache, libMgr))
	mux.HandleFunc("/api/move", handleMove(root, cache, libMgr))
	mux.HandleFunc("/api/delete", handleDelete(root, cache, libMgr))
	mux.HandleFunc("/api/mkdir", handleMkdir(root, cache))
	mux.HandleFunc("/api/rename", handleRename(root, cache, libMgr))
	mux.HandleFunc("/api/list-recursive", handleListRecursive(root))
	mux.HandleFunc("/api/folders/emptied", handleEmptiedFolders(root, libMgr))
	mux.HandleFunc("/api/folders/remove-empty", handleRemoveEmptyFolders(root, cache, libMgr))
}

func handleDelete(root string, cache *media.ScanCache, libMgr *library.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		var req fileOpRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, "Invalid request body", http.StatusBadRequest)
			return
		}
		if len(req.Files) == 0 {
			http.Error(w, "No files specified", http.StatusBadRequest)
			return
		}

		dirsToInvalidate := make(map[string]struct{})
		var results []fileOpResult
		var deleted []string
		for _, file := range req.Files {
			result, dir := deleteEntry(root, file, cache, libMgr)
			results = append(results, result)
			if result.Success && dir != "" {
				dirsToInvalidate[dir] = struct{}{}
				if abs, ok := pathguard.SafePath(root, file); ok {
					deleted = append(deleted, abs)
				}
			}
		}
		for dir := range dirsToInvalidate {
			cache.Invalidate(dir)
		}
		if libMgr != nil {
			libMgr.ForgetFiles(deleted)
		}
		triggerLibraryCleanup(libMgr, dirsToInvalidate)

		writeJSON(w, fileOpResponse{Results: results})
	}
}

// triggerLibraryCleanup queues a background library cleanup for each directory
// that a delete/rename touched, so any library indexing one of these folders
// purges stale DB rows for files that no longer exist. Without this, a photo
// deleted or renamed through the generic file-ops endpoints keeps showing up
// (with a broken thumbnail) in library mode until a manual rescan.
func triggerLibraryCleanup(libMgr *library.Manager, dirs map[string]struct{}) {
	if libMgr == nil {
		return
	}
	for dir := range dirs {
		lib, ok := libMgr.FindLibraryForPath(dir)
		if !ok {
			continue
		}
		rel, err := filepath.Rel(lib.SourcePath, dir)
		if err != nil {
			continue
		}
		if rel == "." {
			rel = ""
		}
		libMgr.TriggerCleanupInFolderBackground(lib.ID, rel)
	}
}

func deleteEntry(root, file string, cache *media.ScanCache, libMgr *library.Manager) (fileOpResult, string) {
	filePath, ok := pathguard.SafePath(root, file)
	if !ok {
		return fileOpResult{File: file, Error: "invalid path"}, ""
	}

	info, err := os.Stat(filePath)
	if err != nil {
		return fileOpResult{File: file, Error: err.Error()}, ""
	}

	if info.IsDir() {
		if lib, ok := libraryInside(libMgr, filePath); ok {
			return fileOpResult{File: file, Error: fmt.Sprintf("this folder holds the library %q; remove the library in Libraries first", lib.Name)}, ""
		}
		if err := os.RemoveAll(filePath); err != nil {
			return fileOpResult{File: file, Error: err.Error()}, ""
		}
		cache.InvalidatePrefix(filePath)
		return fileOpResult{File: file, Success: true}, filepath.Dir(filePath)
	}

	if err := os.Remove(filePath); err != nil {
		return fileOpResult{File: file, Error: err.Error()}, ""
	}
	media.RemoveSidecar(filePath) //nolint:errcheck // the photo is gone; a sidecar left over does no harm
	return fileOpResult{File: file, Success: true}, filepath.Dir(filePath)
}

func handleCopy(root string, cache *media.ScanCache, libMgr *library.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		handleFileOp(w, r, root, copyFile, cache, libMgr, false)
	}
}

func handleMove(root string, cache *media.ScanCache, libMgr *library.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		handleFileOp(w, r, root, moveFile, cache, libMgr, true)
	}
}

func handleFileOp(w http.ResponseWriter, r *http.Request, root string, op func(src, dst string) error, cache *media.ScanCache, libMgr *library.Manager, isMove bool) {
	var req fileOpRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}
	if len(req.Files) == 0 {
		http.Error(w, "No files specified", http.StatusBadRequest)
		return
	}
	destDir, ok := pathguard.SafePath(root, req.Destination)
	if !ok {
		http.Error(w, "Invalid destination path", http.StatusBadRequest)
		return
	}
	if info, err := os.Stat(destDir); err != nil || !info.IsDir() {
		http.Error(w, "Destination is not a valid directory", http.StatusBadRequest)
		return
	}
	done := applyFileOp(root, req.Files, destDir, op)
	for dir := range done.dirs {
		cache.Invalidate(dir)
	}
	writeJSON(w, fileOpResponse{Results: done.results, IndexJob: indexArrivals(libMgr, destDir, done, isMove)})
}

// fileOpDone is what a copy or move did: a result per file, the paths that
// went across, and the folders whose listing changed.
type fileOpDone struct {
	results            []fileOpResult
	srcPaths, dstPaths []string
	dirs               map[string]struct{}
}

func applyFileOp(root string, files []string, destDir string, op func(src, dst string) error) fileOpDone {
	done := fileOpDone{dirs: map[string]struct{}{}}
	for _, file := range files {
		srcPath, ok := pathguard.SafePath(root, file)
		if !ok {
			done.results = append(done.results, fileOpResult{File: file, Error: "invalid source path"})
			continue
		}
		dstPath := filepath.Join(destDir, filepath.Base(srcPath))
		if err := checkDestination(srcPath, dstPath); err != nil {
			done.results = append(done.results, fileOpResult{File: file, Error: err.Error()})
			continue
		}
		if err := op(srcPath, dstPath); err != nil {
			done.results = append(done.results, fileOpResult{File: file, Error: err.Error()})
			continue
		}
		media.CarrySidecar(op, srcPath, dstPath) //nolint:errcheck
		done.dirs[filepath.Dir(srcPath)] = struct{}{}
		done.dirs[destDir] = struct{}{}
		done.srcPaths = append(done.srcPaths, srcPath)
		done.dstPaths = append(done.dstPaths, dstPath)
		done.results = append(done.results, fileOpResult{File: file, Success: true})
	}
	return done
}

// indexArrivals hands the files that arrived to their library's index in the
// background — on a network share that is seconds per new photo, and the
// files are already where they belong — and returns the job that shows it.
// A move out of other libraries, or out of none into none, settles those at
// once.
func indexArrivals(libMgr *library.Manager, destDir string, done fileOpDone, isMove bool) string {
	if libMgr == nil || len(done.dstPaths) == 0 {
		return ""
	}
	destLib, inLibrary := libMgr.FindLibraryForPath(destDir)
	job := ""
	switch {
	case inLibrary && isMove:
		job = libMgr.AddMovedFiles(destLib.ID, filePairs(done.srcPaths, done.dstPaths))
	case inLibrary:
		job = libMgr.AddCopiedFiles(destLib.ID, arrivedFiles(done.srcPaths, done.dstPaths))
	}
	if isMove {
		if !inLibrary {
			libMgr.ForgetFiles(done.srcPaths)
		}
		cleanUpSources(libMgr, done.srcPaths, destLib)
	}
	return job
}

// cleanUpSources checks the folders the files left in libraries other than
// the one they went to.
func cleanUpSources(libMgr *library.Manager, srcPaths []string, destLib *library.Library) {
	dirs := map[string]struct{}{}
	for _, p := range srcPaths {
		dirs[filepath.Dir(p)] = struct{}{}
	}
	for srcDir := range dirs {
		srcLib, ok := libMgr.FindLibraryForPath(srcDir)
		if !ok || (destLib != nil && srcLib.ID == destLib.ID) {
			continue
		}
		relSrc, _ := filepath.Rel(srcLib.SourcePath, srcDir)
		if relSrc == "." {
			relSrc = ""
		}
		libMgr.TriggerCleanupInFolderBackground(srcLib.ID, relSrc)
	}
}

func handleMkdir(root string, cache *media.ScanCache) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		var req struct {
			Path string `json:"path"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, "Invalid request body", http.StatusBadRequest)
			return
		}

		dirPath, ok := pathguard.SafePath(root, req.Path)
		if !ok {
			http.Error(w, "Invalid path", http.StatusBadRequest)
			return
		}

		if err := os.Mkdir(dirPath, 0755); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		cache.Invalidate(filepath.Dir(dirPath))
		writeJSON(w, map[string]bool{"success": true})
	}
}

func handleRename(root string, cache *media.ScanCache, libMgr *library.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		var req struct {
			Path string `json:"path"`
			Name string `json:"name"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, "Invalid request body", http.StatusBadRequest)
			return
		}

		if req.Name == "" || req.Name == "." || req.Name == ".." || filepath.Base(req.Name) != req.Name {
			http.Error(w, "Invalid name", http.StatusBadRequest)
			return
		}

		srcPath, ok := pathguard.SafePath(root, req.Path)
		if !ok {
			http.Error(w, "Invalid path", http.StatusBadRequest)
			return
		}

		srcInfo, err := os.Stat(srcPath)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		if srcInfo.IsDir() {
			if lib, ok := libraryInside(libMgr, srcPath); ok {
				http.Error(w, fmt.Sprintf("This folder holds the library %q. Renamed, the library would lose its photos, so it keeps its name.", lib.Name), http.StatusConflict)
				return
			}
		}

		dstPath := filepath.Join(filepath.Dir(srcPath), req.Name)
		// "IMG.jpg" for "img.jpg" is the same file on macOS and a NAS share:
		// only its letter case changes, which is allowed.
		if dstInfo, err := os.Stat(dstPath); err == nil && !os.SameFile(srcInfo, dstInfo) {
			http.Error(w, "something with that name is already there. Choose another name.", http.StatusConflict)
			return
		}
		if !srcInfo.IsDir() && media.SidecarTaken(srcPath, dstPath) {
			http.Error(w, "a photo of that name is already there with its own sidecar. Choose another name.", http.StatusConflict)
			return
		}

		if err := os.Rename(srcPath, dstPath); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		if !srcInfo.IsDir() {
			media.CarrySidecar(os.Rename, srcPath, dstPath) //nolint:errcheck
		} else {
			cache.InvalidatePrefix(srcPath)
		}
		parentDir := filepath.Dir(srcPath)
		cache.Invalidate(parentDir)

		// Keep the library index in sync: a plain file rename can be resolved
		// immediately via content-hash matching (mirrors handleCopy/handleMove);
		// a directory rename needs a folder-scoped cleanup to purge the old
		// path_hint rows, since IndexFilesSync only indexes individual files.
		if libMgr != nil {
			if srcInfo.IsDir() {
				reindexRenamedFolder(libMgr, srcPath, dstPath)
			} else if lib, ok := libMgr.FindLibraryForPath(dstPath); ok {
				libMgr.IndexFilesSync(lib.ID, []string{dstPath})
			}
			triggerLibraryCleanup(libMgr, map[string]struct{}{parentDir: {}})
		}

		writeJSON(w, map[string]bool{"success": true})
	}
}

func handleListRecursive(root string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		var req struct {
			Path string `json:"path"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, "Invalid request body", http.StatusBadRequest)
			return
		}

		dirPath, ok := pathguard.SafePath(root, req.Path)
		if !ok {
			http.Error(w, "Invalid path", http.StatusBadRequest)
			return
		}
		info, err := os.Stat(dirPath)
		if err != nil || !info.IsDir() {
			http.Error(w, "Not a directory", http.StatusBadRequest)
			return
		}

		files, dirs, err := walkDirEntries(root, dirPath)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		writeJSON(w, map[string]interface{}{"files": files, "dirs": dirs})
	}
}

func walkDirEntries(root, dirPath string) (files, dirs []string, err error) {
	const maxEntries = 100000
	count := 0

	walkErr := filepath.WalkDir(dirPath, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		count++
		if count > maxEntries {
			return fmt.Errorf("too many entries")
		}
		rel, err := filepath.Rel(root, path)
		if err != nil {
			return nil
		}
		if d.IsDir() {
			if path != dirPath {
				dirs = append(dirs, rel)
			}
		} else {
			files = append(files, rel)
		}
		return nil
	})

	if walkErr != nil && !strings.Contains(walkErr.Error(), "too many entries") {
		return nil, nil, walkErr
	}

	sort.Slice(dirs, func(i, j int) bool {
		di := strings.Count(dirs[i], string(filepath.Separator))
		dj := strings.Count(dirs[j], string(filepath.Separator))
		if di != dj {
			return di < dj
		}
		return dirs[i] < dirs[j]
	})

	return files, dirs, nil
}

// checkDestination refuses what a copy or move must not do: a folder into
// itself or a folder inside it — it was copied into itself again and again
// until the path grew too long — and a photo whose sidecar would overwrite
// another photo's at the destination.
func checkDestination(src, dst string) error {
	info, err := os.Stat(src)
	if err != nil {
		return err
	}
	if info.IsDir() {
		if inside(dst, src) {
			return fmt.Errorf("a folder cannot go into itself")
		}
		return nil
	}
	if media.SidecarTaken(src, dst) {
		return media.ErrSidecarTaken
	}
	return nil
}

// inside says path lies in dir or below it, both compared with their
// symlinks resolved: on macOS /var is /private/var, and a path given one
// way and a folder the other were not seen as one.
func inside(path, dir string) bool {
	parent := filepath.Dir(path)
	if r, err := filepath.EvalSymlinks(parent); err == nil {
		parent = r
	}
	if r, err := filepath.EvalSymlinks(dir); err == nil {
		dir = r
	}
	rel, err := filepath.Rel(dir, parent)
	return err == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator))
}

func copyFile(src, dst string) error {
	info, err := os.Stat(src)
	if err != nil {
		return err
	}
	if info.IsDir() {
		return copyDir(src, dst)
	}
	if _, err := os.Stat(dst); err == nil {
		return fmt.Errorf("destination file already exists")
	}

	srcFile, err := os.Open(src)
	if err != nil {
		return err
	}
	defer srcFile.Close()

	// O_EXCL: a file that appeared since the check is not written over.
	dstFile, err := os.OpenFile(dst, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		return err
	}
	if _, err := io.Copy(dstFile, srcFile); err != nil {
		dstFile.Close()
		os.Remove(dst)
		return err
	}
	if err := dstFile.Close(); err != nil {
		return err
	}
	// The copy keeps the date it was last changed: a photo without a date
	// in its EXIF is sorted by it.
	return os.Chtimes(dst, info.ModTime(), info.ModTime())
}

func copyDir(src, dst string) error {
	if _, err := os.Stat(dst); err == nil {
		return fmt.Errorf("destination already exists")
	}
	// A folder just made may be listed by another spelling than it was given.
	speller := spelling.New(filepath.Dir(dst))
	return filepath.WalkDir(src, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		rel, err := filepath.Rel(src, path)
		if err != nil {
			return err
		}
		target := speller.AsListed(filepath.Join(dst, rel))
		if d.IsDir() {
			return os.MkdirAll(target, 0755)
		}
		in, err := os.Open(path)
		if err != nil {
			return err
		}
		defer in.Close()
		out, err := os.Create(target)
		if err != nil {
			return err
		}
		defer out.Close()
		if _, err := io.Copy(out, in); err != nil {
			os.Remove(target)
			return err
		}
		return nil
	})
}

func moveFile(src, dst string) error {
	info, err := os.Stat(src)
	if err != nil {
		return err
	}
	if info.IsDir() {
		if _, err := os.Stat(dst); err == nil {
			return fmt.Errorf("destination already exists")
		}
		if err := os.Rename(src, dst); err == nil {
			return nil
		}
		if err := copyDir(src, dst); err != nil {
			return err
		}
		return os.RemoveAll(src)
	}

	if _, err := os.Stat(dst); err == nil {
		return fmt.Errorf("destination file already exists")
	}
	if err := os.Rename(src, dst); err == nil {
		return nil
	}
	if err := copyFile(src, dst); err != nil {
		return err
	}
	return os.Remove(src)
}

func writeJSON(w http.ResponseWriter, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}

// arrivedFiles lists the files a copy brought, a folder by its photos.
func arrivedFiles(srcPaths, dstPaths []string) []string {
	var files []string
	for _, p := range filePairs(srcPaths, dstPaths) {
		files = append(files, p[1])
	}
	return files
}
