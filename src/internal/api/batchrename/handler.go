package batchrename

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"

	"huepattl.de/unterlumen/internal/library"
	"huepattl.de/unterlumen/internal/media"
	"huepattl.de/unterlumen/internal/pathguard"
)

type batchRenameRequest struct {
	Files   []string `json:"files"`
	Pattern string   `json:"pattern"`
}

type batchRenameMapping struct {
	File    string `json:"file"`
	NewName string `json:"newName"`
	Error   string `json:"error,omitempty"`
}

type batchRenamePreviewResponse struct {
	Mappings  []batchRenameMapping `json:"mappings"`
	Conflicts int                  `json:"conflicts"`
}

type batchRenameResult struct {
	File    string `json:"file"`
	Success bool   `json:"success"`
	Error   string `json:"error,omitempty"`
}

type batchRenameExecuteResponse struct {
	Results        []batchRenameResult `json:"results"`
	LibraryUpdated bool                `json:"libraryUpdated,omitempty"`
}

// Handle registers the batch-rename routes on mux.
// libMgr may be nil if library support could not be initialised.
func Handle(mux *http.ServeMux, root string, cache *media.ScanCache, libMgr *library.Manager) {
	mux.HandleFunc("/api/batch-rename/preview", handleBatchRenamePreview(root, cache))
	mux.HandleFunc("/api/batch-rename/execute", handleBatchRenameExecute(root, cache, libMgr))
}

func handleBatchRenamePreview(root string, cache *media.ScanCache) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		req, ok := decodeRenameRequest(w, r)
		if !ok {
			return
		}

		mappings := resolveBatchMappings(root, req.Files, req.Pattern)
		conflicts := applyConflictSuffixes(mappings)

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(batchRenamePreviewResponse{Mappings: mappings, Conflicts: conflicts})
	}
}

func handleBatchRenameExecute(root string, cache *media.ScanCache, libMgr *library.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		req, ok := decodeRenameRequest(w, r)
		if !ok {
			return
		}

		mappings := resolveBatchMappings(root, req.Files, req.Pattern)
		applyConflictSuffixes(mappings)

		if results, hasErrors := validateNoErrors(mappings); hasErrors {
			w.Header().Set("Content-Type", "application/json")
			json.NewEncoder(w).Encode(batchRenameExecuteResponse{Results: results})
			return
		}

		if results, hasCollision := checkExternalCollisions(root, mappings); hasCollision {
			w.Header().Set("Content-Type", "application/json")
			json.NewEncoder(w).Encode(batchRenameExecuteResponse{Results: results})
			return
		}

		pairs := buildRenamePairs(root, mappings)
		results := executeTwoPassRename(pairs)

		renamed := renamedPairs(pairs, results)
		for _, pair := range renamed {
			cache.Invalidate(filepath.Dir(pair[1]))
		}
		libraryUpdated := syncRenamed(libMgr, renamed)

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(batchRenameExecuteResponse{Results: results, LibraryUpdated: libraryUpdated})
	}
}

func decodeRenameRequest(w http.ResponseWriter, r *http.Request) (batchRenameRequest, bool) {
	var req batchRenameRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return req, false
	}
	if len(req.Files) == 0 {
		http.Error(w, "No files specified", http.StatusBadRequest)
		return req, false
	}
	if req.Pattern == "" {
		http.Error(w, "No pattern specified", http.StatusBadRequest)
		return req, false
	}
	return req, true
}

func validateNoErrors(mappings []batchRenameMapping) ([]batchRenameResult, bool) {
	for _, m := range mappings {
		if m.Error != "" {
			results := make([]batchRenameResult, len(mappings))
			for i, mm := range mappings {
				results[i] = batchRenameResult{File: mm.File, Success: mm.Error == "", Error: mm.Error}
			}
			return results, true
		}
	}
	return nil, false
}

// checkExternalCollisions refuses the batch when a new name, or its sidecar,
// would land on a file that is not one of those being renamed — compared as
// the disk sees it, so "IMG.jpg" is the same file as "img.jpg" on macOS.
func checkExternalCollisions(root string, mappings []batchRenameMapping) ([]batchRenameResult, bool) {
	var members []os.FileInfo
	for _, m := range mappings {
		if abs, ok := pathguard.SafePath(root, m.File); ok {
			for _, p := range []string{abs, media.SidecarPath(abs)} {
				if info, err := os.Stat(p); err == nil {
					members = append(members, info)
				}
			}
		}
	}
	for _, m := range mappings {
		abs, ok := pathguard.SafePath(root, m.File)
		if !ok {
			continue
		}
		dest := filepath.Join(filepath.Dir(abs), m.NewName)
		for _, p := range []string{dest, media.SidecarPath(dest)} {
			if takenByOther(p, members) {
				return collisionResults(mappings, filepath.Base(p)), true
			}
		}
	}
	return nil, false
}

// takenByOther says path is a file other than the batch's own.
func takenByOther(path string, members []os.FileInfo) bool {
	info, err := os.Stat(path)
	if err != nil {
		return false
	}
	for _, m := range members {
		if os.SameFile(info, m) {
			return false
		}
	}
	return true
}

func collisionResults(mappings []batchRenameMapping, name string) []batchRenameResult {
	results := make([]batchRenameResult, len(mappings))
	for i, mm := range mappings {
		results[i] = batchRenameResult{File: mm.File, Error: fmt.Sprintf("destination '%s' already exists", name)}
	}
	return results
}

type renamePair struct {
	absPath  string
	dir      string
	tempName string
	newName  string
	relFile  string
}

func buildRenamePairs(root string, mappings []batchRenameMapping) []renamePair {
	pairs := make([]renamePair, 0, len(mappings))
	for i, m := range mappings {
		abs, ok := pathguard.SafePath(root, m.File)
		if !ok {
			continue
		}
		ext := filepath.Ext(abs)
		tempName := fmt.Sprintf("_batch_tmp_%03d_%s%s", i, filepath.Base(abs), ext)
		pairs = append(pairs, renamePair{
			absPath:  abs,
			dir:      filepath.Dir(abs),
			tempName: tempName,
			newName:  m.NewName,
			relFile:  m.File,
		})
	}
	return pairs
}

func executeTwoPassRename(pairs []renamePair) []batchRenameResult {
	results := make([]batchRenameResult, len(pairs))

	for i, p := range pairs {
		tempPath := filepath.Join(p.dir, p.tempName)
		if err := os.Rename(p.absPath, tempPath); err != nil {
			results[i] = batchRenameResult{File: p.relFile, Error: fmt.Sprintf("temp rename failed: %v", err)}
			continue
		}
		// The sidecar goes through both passes with its photo, so a pair of
		// names being swapped does not have the two sidecars collide either.
		media.CarrySidecar(os.Rename, p.absPath, tempPath) //nolint:errcheck
	}

	for i, p := range pairs {
		if results[i].Error != "" {
			continue
		}
		tempPath := filepath.Join(p.dir, p.tempName)
		finalPath := filepath.Join(p.dir, p.newName)
		if err := os.Rename(tempPath, finalPath); err != nil {
			results[i] = batchRenameResult{File: p.relFile, Error: fmt.Sprintf("final rename failed: %v", err)}
			os.Rename(tempPath, p.absPath)                     // attempt restore
			media.CarrySidecar(os.Rename, tempPath, p.absPath) //nolint:errcheck
		} else {
			carryRenamedSidecar(tempPath, finalPath)
			results[i] = batchRenameResult{File: p.relFile, Success: true}
		}
	}

	return results
}

// carryRenamedSidecar takes the photo's sidecar from its temporary name to
// its new one. The HEIF and the JPEG of one shot renamed to one name both
// arrive with the same sidecar; the second, a copy of it, is dropped
// rather than left behind under the temporary name.
func carryRenamedSidecar(tempPath, finalPath string) {
	err := media.CarrySidecar(os.Rename, tempPath, finalPath)
	if !errors.Is(err, media.ErrSidecarTaken) {
		return
	}
	tempSidecar, finalSidecar := media.SidecarPath(tempPath), media.SidecarPath(finalPath)
	a, errA := os.ReadFile(tempSidecar)
	b, errB := os.ReadFile(finalSidecar)
	if errA == nil && errB == nil && bytes.Equal(a, b) {
		os.Remove(tempSidecar) //nolint:errcheck
	}
}

// renamedPairs are the [old, new] absolute paths of the files renamed.
func renamedPairs(pairs []renamePair, results []batchRenameResult) [][2]string {
	ok := make(map[string]bool, len(results))
	for _, res := range results {
		if res.Success {
			ok[res.File] = true
		}
	}
	var out [][2]string
	for _, p := range pairs {
		if ok[p.relFile] {
			out = append(out, [2]string{p.absPath, filepath.Join(p.dir, p.newName)})
		}
	}
	return out
}

// A rename never moves a file to a different directory, so every renamed
// file still belongs to whichever library (if any) already owned it; its
// path changes there, its content does not.
func syncRenamed(libMgr *library.Manager, renamed [][2]string) bool {
	if libMgr == nil {
		return false
	}
	byLibrary := make(map[string][][2]string)
	for _, pair := range renamed {
		if lib, ok := libMgr.FindLibraryForPath(filepath.Dir(pair[1])); ok {
			byLibrary[lib.ID] = append(byLibrary[lib.ID], pair)
		}
	}
	updated := false
	for libID, pairs := range byLibrary {
		if libMgr.IndexMovedFiles(libID, pairs) {
			updated = true
		}
	}
	return updated
}
