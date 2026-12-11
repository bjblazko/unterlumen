package browse

import (
	"fmt"
	"net/http"
	"os"
	"strconv"
	"time"

	"huepattl.de/unterlumen/internal/library"
	"huepattl.de/unterlumen/internal/media"
	"huepattl.de/unterlumen/internal/pathguard"
)

const thumbnailMaxDim = 300

const (
	thumbnailQualityStandard = "standard"
	thumbnailQualityHigh     = "high"
)

func handleThumbnail(root string, libMgr *library.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		relPath := r.URL.Query().Get("path")
		if relPath == "" {
			http.Error(w, "Missing path parameter", http.StatusBadRequest)
			return
		}

		absPath, ok := pathguard.SafePath(root, relPath)
		if !ok {
			refusePath(w, root, relPath)
			return
		}

		size := parseThumbnailSize(r.URL.Query().Get("size"))
		quality := parseThumbnailQuality(r.URL.Query().Get("quality"))
		if unchangedThumbnail(w, r, absPath, size, quality) {
			return
		}
		ctx := r.Context()

		// Library fast path: if this file is indexed in a library, serve the
		// pre-generated thumbnail instead of decoding the original (especially
		// valuable for HEIF files where decoding requires sips/ffmpeg).
		if libMgr != nil && quality == thumbnailQualityStandard {
			if libThumbPath, found := libMgr.FindThumbnailForPath(absPath); found {
				data, _, err := media.GenerateThumbnailCached(ctx, libThumbPath, size, 0)
				if err == nil {
					serveThumbnail(w, data, "image/jpeg")
					return
				}
				if ctx.Err() != nil {
					return
				}
			}
		}

		if media.IsVideo(absPath) {
			serveVideoThumbnail(w, r, absPath, size)
			return
		}

		if media.IsHEIF(absPath) {
			serveHEIFThumbnail(w, r, absPath, size, quality)
			return
		}

		// Standard quality: try the embedded EXIF thumbnail first (single NAS read,
		// disk-cached, concurrency-limited). Fall through only when unavailable.
		if quality == thumbnailQualityStandard && size <= thumbnailMaxDim {
			thumb, ct, err := media.ExtractThumbnailCached(ctx, absPath)
			if err == nil {
				serveThumbnail(w, thumb, ct)
				return
			}
			if ctx.Err() != nil {
				return
			}
		}

		// Full decode fallback (always used for high quality).
		orientation := media.ExtractOrientation(absPath)
		thumb, ct, err := media.GenerateThumbnailCached(ctx, absPath, size, orientation)
		if err != nil {
			if ctx.Err() != nil {
				return
			}
			http.Error(w, "Failed to generate thumbnail", http.StatusInternalServerError)
			return
		}
		serveThumbnail(w, thumb, ct)
	}
}

func parseThumbnailSize(s string) int {
	if s != "" {
		if n, err := strconv.Atoi(s); err == nil && n >= 50 && n <= 1024 {
			return n
		}
	}
	return thumbnailMaxDim
}

func parseThumbnailQuality(s string) string {
	if s == thumbnailQualityHigh {
		return thumbnailQualityHigh
	}
	return thumbnailQualityStandard
}

func serveHEIFThumbnail(w http.ResponseWriter, r *http.Request, absPath string, size int, quality string) {
	ctx := r.Context()
	var (
		thumb []byte
		err   error
	)

	if quality == thumbnailQualityHigh {
		thumb, err = media.GenerateHEIFThumbnail(ctx, absPath, size)
	} else {
		thumb, err = media.ExtractHEIFPreviewThumbnail(ctx, absPath, size)
	}
	if err != nil {
		if ctx.Err() != nil {
			return
		}
		http.Error(w, "Failed to generate HEIF thumbnail", http.StatusInternalServerError)
		return
	}
	serveThumbnail(w, thumb, "image/jpeg")
}

func serveVideoThumbnail(w http.ResponseWriter, r *http.Request, absPath string, size int) {
	thumb, err := media.VideoPosterCached(r.Context(), absPath, size)
	if err != nil {
		if r.Context().Err() != nil {
			return
		}
		http.Error(w, "Failed to take a still frame of the video", http.StatusInternalServerError)
		return
	}
	serveThumbnail(w, thumb, "image/jpeg")
}

func serveThumbnail(w http.ResponseWriter, data []byte, contentType string) {
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Cache-Control", "no-cache")
	w.Write(data)
}

// thumbnailsSince stamps every thumbnail's tag with this server's start: a
// new version may draw thumbnails differently, and after a restart the
// browser takes each one once more.
var thumbnailsSince = strconv.FormatInt(time.Now().UnixNano(), 36)

// unchangedThumbnail tags the thumbnail by its photo's file, and answers 304
// when the browser has it already. Without a tag a folder's thumbnails were
// sent again on every visit, each read again from the NAS.
func unchangedThumbnail(w http.ResponseWriter, r *http.Request, absPath string, size int, quality string) bool {
	info, err := os.Stat(absPath)
	if err != nil {
		return false
	}
	etag := fmt.Sprintf(`"%s-%x-%x-%d-%s"`, thumbnailsSince, info.ModTime().UnixNano(), info.Size(), size, quality)
	w.Header().Set("ETag", etag)
	w.Header().Set("Cache-Control", "no-cache")
	if r.Header.Get("If-None-Match") == etag {
		w.WriteHeader(http.StatusNotModified)
		return true
	}
	return false
}
