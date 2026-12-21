package publish

import (
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"huepattl.de/unterlumen/internal/channels"
	"huepattl.de/unterlumen/internal/deploy"
	lib "huepattl.de/unterlumen/internal/library"
	"huepattl.de/unterlumen/internal/media"
	"huepattl.de/unterlumen/internal/site"
)

// The photos of a share-link gallery, as the gallery has them: its own
// copies, which stay when an original is deleted. Taking one out of the
// gallery is the only way it leaves: deleting the original, or publishing
// again, keeps the gallery as it is (feature doc 2026-12-07).

func registerGalleryPhotoRoutes(mux *http.ServeMux, mgr *lib.Manager, chStore *channels.Store) {
	mux.HandleFunc("GET /api/channels/{slug}/galleries/{postID}/photos", listGalleryPhotos(chStore))
	mux.HandleFunc("GET /api/channels/{slug}/galleries/{postID}/thumbs/{file}", serveGalleryThumb(chStore))
	mux.HandleFunc("POST /api/channels/{slug}/galleries/{postID}/remove-photos", trackDestination(mgr, chStore, "Taking photos out of a gallery of", removeGalleryPhotos(mgr, chStore)))
}

// galleryPhoto is one photo or video of a gallery, named by its file in the gallery.
type galleryPhoto struct {
	File     string  `json:"file"`
	PhotoID  string  `json:"photoID,omitempty"`
	HasThumb bool    `json:"hasThumb"`
	Video    bool    `json:"video,omitempty"`
	Duration float64 `json:"duration,omitempty"`
}

func listGalleryPhotos(chStore *channels.Store) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		_, gs, status, err := shareLinkGallery(chStore, r.PathValue("slug"), r.PathValue("postID"))
		if err != nil {
			http.Error(w, err.Error(), status)
			return
		}
		out := make([]galleryPhoto, 0, len(gs.Photos))
		for _, p := range gs.Photos {
			out = append(out, galleryPhoto{File: p.Filename, PhotoID: p.PhotoID, HasThumb: p.ThumbFilename != "", Video: media.IsVideo(p.Filename), Duration: p.Duration})
		}
		writeJSON(w, out)
	}
}

// serveGalleryThumb sends a thumbnail from the gallery's own folder; only a
// file the gallery lists is served.
func serveGalleryThumb(chStore *channels.Store) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		slug, postID, file := r.PathValue("slug"), r.PathValue("postID"), r.PathValue("file")
		_, gs, status, err := shareLinkGallery(chStore, slug, postID)
		if err != nil {
			http.Error(w, err.Error(), status)
			return
		}
		for _, p := range gs.Photos {
			if p.Filename == file && p.ThumbFilename != "" && site.SafeFolderName(file) {
				w.Header().Set("Cache-Control", "no-cache")
				http.ServeFile(w, r, filepath.Join(chStore.OutputDir(slug), postID, p.ThumbFilename))
				return
			}
		}
		http.Error(w, "this gallery has no such photo", http.StatusNotFound)
	}
}

func removeGalleryPhotos(mgr *lib.Manager, chStore *channels.Store) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Files []string `json:"files"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil || len(body.Files) == 0 {
			http.Error(w, "the photos to take out are missing", http.StatusBadRequest)
			return
		}
		slug, postID := r.PathValue("slug"), r.PathValue("postID")
		ch, gs, status, err := shareLinkGallery(chStore, slug, postID)
		if err != nil {
			http.Error(w, err.Error(), status)
			return
		}
		dir := filepath.Join(chStore.OutputDir(slug), postID)
		removed, err := takeOutOfGallery(dir, gs, body.Files)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		result := map[string]any{
			"removed":            len(removed),
			"left":               len(gs.Photos),
			"sidecarsNotCleared": forgetAlbumInPhotos(mgr, slug, postID, removed),
		}
		if ch.Handler == "rsync" {
			deleteRemoteFiles(ch, postID, removed, result)
		}
		writeJSON(w, result)
	}
}

// takeOutOfGallery takes the named photos out of the gallery: out of its
// state, its folder, its download and its page. It returns them, and
// refuses when a name is not one of the gallery's.
func takeOutOfGallery(dir string, gs *site.GalleryState, files []string) ([]site.Photo, error) {
	going := make(map[string]bool, len(files))
	for _, f := range files {
		going[f] = true
	}
	var kept, removed []site.Photo
	for _, p := range gs.Photos {
		if going[p.Filename] {
			removed = append(removed, p)
		} else {
			kept = append(kept, p)
		}
	}
	if len(removed) != len(going) {
		return nil, errors.New("not every photo named is in this gallery; open it again")
	}
	// The names come from gallery.json, a file: only a name inside the
	// gallery's folder is deleted, here and on the host.
	for _, p := range removed {
		if !galleryFileName(p.Filename) || (p.ThumbFilename != "" && !galleryFileName(p.ThumbFilename)) {
			return nil, errors.New("this gallery names a file outside its folder; it was left as it is")
		}
	}
	gs.Photos, gs.PhotoCount = kept, len(kept)
	gs.GeneratedAt = time.Now().UTC() // the page changed here; online only after the upload
	if err := site.SaveGalleryState(filepath.Join(dir, "gallery.json"), gs); err != nil {
		return nil, err
	}
	for _, p := range removed {
		os.Remove(filepath.Join(dir, p.Filename)) //nolint:errcheck // gone already is fine
		if p.ThumbFilename != "" {
			os.Remove(filepath.Join(dir, p.ThumbFilename)) //nolint:errcheck
		}
	}
	if gs.HasZip {
		if err := createGalleryZip(zipEntries(kept), dir, "photos.zip"); err != nil {
			return nil, err
		}
	}
	return removed, regenerateGalleryFolder(dir, gs)
}

// galleryFileName says name is a file of the gallery: a plain name, or one
// in its thumbs folder.
func galleryFileName(name string) bool {
	if rest, ok := strings.CutPrefix(name, "thumbs/"); ok {
		return site.SafeFolderName(rest)
	}
	return site.SafeFolderName(name)
}

func zipEntries(photos []site.Photo) []buildResult {
	out := make([]buildResult, len(photos))
	for i, p := range photos {
		out[i] = buildResult{Filename: p.Filename}
	}
	return out
}

// deleteRemoteFiles deletes the photos' files from the upload host, one by
// one under the gallery's folder: the upload never deletes there, since
// several destinations may share the host's folder.
func deleteRemoteFiles(ch *channels.Channel, postID string, removed []site.Photo, result map[string]any) {
	target, err := deploy.TargetFromConfig(ch.HandlerConfig)
	if err != nil {
		result["remoteDeleteError"] = err.Error()
		return
	}
	for _, p := range removed {
		for _, f := range []string{p.Filename, p.ThumbFilename} {
			if f == "" {
				continue
			}
			if out, err := deploy.DeleteRemote(target, postID+"/"+f); err != nil {
				result["remoteDeleteError"] = err.Error() + "\n" + out
				return
			}
		}
	}
	result["remoteDeleted"] = true
}
