// Package rotate turns a photo in place (ADR-0065).
package rotate

import (
	"encoding/json"
	"errors"
	"net/http"
	"path/filepath"

	"huepattl.de/unterlumen/internal/library"
	"huepattl.de/unterlumen/internal/media"
	"huepattl.de/unterlumen/internal/pathguard"
)

type rotateRequest struct {
	Path     string `json:"path"`     // browse-root relative
	Quarters int    `json:"quarters"` // clockwise: 1 right, 2 upside down, 3 left
}

// Handle registers POST /api/rotate on mux. libMgr may be nil.
func Handle(mux *http.ServeMux, root string, cache *media.ScanCache, libMgr *library.Manager) {
	mux.HandleFunc("POST /api/rotate", handleRotate(root, cache, libMgr))
}

func handleRotate(root string, cache *media.ScanCache, libMgr *library.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var req rotateRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, "invalid request body", http.StatusBadRequest)
			return
		}
		if req.Quarters < 1 || req.Quarters > 3 {
			http.Error(w, "quarters must be 1, 2 or 3", http.StatusBadRequest)
			return
		}
		absPath, ok := pathguard.SafePath(root, req.Path)
		if !ok || req.Path == "" {
			http.Error(w, "invalid path", http.StatusBadRequest)
			return
		}
		if !media.IsSupportedImage(absPath) {
			http.Error(w, "unsupported image format", http.StatusBadRequest)
			return
		}

		if err := media.RotateImage(absPath, req.Quarters); err != nil {
			http.Error(w, err.Error(), statusOf(err))
			return
		}

		media.EvictFile(absPath)
		cache.Invalidate(filepath.Dir(absPath))
		reindex(libMgr, absPath)

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]bool{"ok": true})
	}
}

// statusOf tells a turn this installation cannot make from one that failed.
func statusOf(err error) int {
	if errors.Is(err, media.ErrHEIFNeedsSips) || errors.Is(err, media.ErrRotateForeignRegions) {
		return http.StatusConflict
	}
	return http.StatusInternalServerError
}

// reindex gives every library holding the photo its new content at once: a
// turn is new content, so a new photo ID (ADR-0052), and a library that
// waited for its next check would show the photo as it was.
func reindex(libMgr *library.Manager, absPath string) {
	if libMgr == nil {
		return
	}
	for _, lib := range libMgr.LibrariesForPath(absPath) {
		libMgr.IndexFilesSync(lib.ID, []string{absPath})
	}
}
