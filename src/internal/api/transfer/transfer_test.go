package transfer

import (
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

func get(t *testing.T, h http.Handler, path string, header map[string]string) *http.Response {
	t.Helper()
	req := httptest.NewRequest(http.MethodGet, path, nil)
	for k, v := range header {
		req.Header.Set(k, v)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec.Result()
}

func body(t *testing.T, r *http.Response) string {
	t.Helper()
	var rd io.Reader = r.Body
	if r.Header.Get("Content-Encoding") == "gzip" {
		gz, err := gzip.NewReader(r.Body)
		if err != nil {
			t.Fatal(err)
		}
		rd = gz
	}
	b, err := io.ReadAll(rd)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

var bigJSON = `{"points":[` + strings.Repeat(`{"x":1,"y":2},`, 500) + `{}]}`

func jsonHandler(text string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		io.WriteString(w, text) //nolint:errcheck
	})
}

func TestJSONIsCompressedForThoseWhoAccept(t *testing.T) {
	h := Gzip(jsonHandler(bigJSON))
	r := get(t, h, "/api/x", map[string]string{"Accept-Encoding": "gzip, br"})
	if r.Header.Get("Content-Encoding") != "gzip" {
		t.Fatalf("not compressed: %v", r.Header)
	}
	if got := body(t, r); got != bigJSON {
		t.Errorf("body changed: %d bytes", len(got))
	}
	plain := get(t, h, "/api/x", nil)
	if plain.Header.Get("Content-Encoding") != "" || body(t, plain) != bigJSON {
		t.Error("a client without gzip got it compressed")
	}
}

func TestStreamsRangesImagesAndSmallBodiesPass(t *testing.T) {
	cases := map[string]struct {
		h      http.Handler
		header map[string]string
	}{
		"event stream": {http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", "text/event-stream")
			io.WriteString(w, strings.Repeat("data: x\n\n", 300)) //nolint:errcheck
		}), nil},
		"range": {jsonHandler(bigJSON), map[string]string{"Range": "bytes=0-10"}},
		"jpeg": {http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", "image/jpeg")
			w.Write(make([]byte, 5000)) //nolint:errcheck
		}), nil},
		"small": {http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Content-Length", "2")
			io.WriteString(w, "{}") //nolint:errcheck
		}), nil},
	}
	for name, c := range cases {
		header := map[string]string{"Accept-Encoding": "gzip"}
		for k, v := range c.header {
			header[k] = v
		}
		if r := get(t, Gzip(c.h), "/x", header); r.Header.Get("Content-Encoding") != "" {
			t.Errorf("%s was compressed", name)
		}
	}
}

func TestAnAssetIsRevalidatedByItsContent(t *testing.T) {
	files := fstest.MapFS{
		"index.html": {Data: []byte("<!doctype html><title>x</title>")},
		"js/app.js":  {Data: []byte(strings.Repeat("console.log(1);\n", 200))},
	}
	h := Gzip(Assets(files))
	first := get(t, h, "/js/app.js", map[string]string{"Accept-Encoding": "gzip"})
	etag := first.Header.Get("ETag")
	if first.StatusCode != 200 || etag == "" || first.Header.Get("Content-Encoding") != "gzip" {
		t.Fatalf("first: %d, etag %q, %v", first.StatusCode, etag, first.Header)
	}
	if first.Header.Get("Cache-Control") != "no-cache" {
		t.Error("a script is not revalidated")
	}
	again := get(t, h, "/js/app.js", map[string]string{"Accept-Encoding": "gzip", "If-None-Match": etag})
	if again.StatusCode != http.StatusNotModified {
		t.Errorf("unchanged file: %d, want 304", again.StatusCode)
	}
	if root := get(t, h, "/", nil); root.StatusCode != 200 || root.Header.Get("ETag") == "" {
		t.Errorf("the page: %d, etag %q", root.StatusCode, root.Header.Get("ETag"))
	}
	files["js/app.js"] = &fstest.MapFile{Data: []byte("changed")}
	changed := get(t, Gzip(Assets(files)), "/js/app.js", map[string]string{"If-None-Match": etag})
	if changed.StatusCode != 200 || body(t, changed) != "changed" {
		t.Errorf("a changed file: %d", changed.StatusCode)
	}
}
