package transfer

import (
	"crypto/sha256"
	"encoding/hex"
	"io/fs"
	"net/http"
	"path"
	"strings"
	"sync"
)

// Assets serves the app's own files, embedded in the binary, each with an
// ETag of its content. Embedded files have no modification time, so without
// one "no-cache" made the browser fetch all of them again on every load,
// 3.8 MB; with it, an unchanged file answers 304 and nothing more. A new
// build changes the tag of every file it changed.
func Assets(files fs.FS) http.Handler {
	tags := &assetTags{files: files, tag: map[string]string{}}
	server := http.FileServer(http.FS(files))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p := r.URL.Path
		if strings.HasSuffix(p, ".js") || strings.HasSuffix(p, ".mjs") || strings.HasSuffix(p, ".css") || strings.HasSuffix(p, ".html") || p == "/" {
			w.Header().Set("Cache-Control", "no-cache")
		}
		if etag := tags.of(p); etag != "" {
			w.Header().Set("ETag", etag)
		}
		server.ServeHTTP(w, r)
	})
}

// assetTags remembers each file's tag once it is asked for.
type assetTags struct {
	files fs.FS
	mu    sync.Mutex
	tag   map[string]string
}

func (a *assetTags) of(urlPath string) string {
	name := strings.TrimPrefix(path.Clean("/"+urlPath), "/")
	if name == "" || strings.HasSuffix(urlPath, "/") {
		name = path.Join(name, "index.html")
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	if t, ok := a.tag[name]; ok {
		return t
	}
	b, err := fs.ReadFile(a.files, name)
	if err != nil {
		return "" // not a file: the file server answers for it
	}
	sum := sha256.Sum256(b)
	t := `"` + hex.EncodeToString(sum[:8]) + `"`
	a.tag[name] = t
	return t
}
