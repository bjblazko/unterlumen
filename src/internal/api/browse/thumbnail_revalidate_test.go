package browse

import (
	"image"
	"image/color"
	"image/jpeg"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// A folder's thumbnails are sent once; asked again unchanged, the server
// answers 304 without reading the photo. A changed photo is sent again.
func TestAnUnchangedThumbnailIsNotSentAgain(t *testing.T) {
	root := t.TempDir()
	photo := filepath.Join(root, "a.jpg")
	img := image.NewRGBA(image.Rect(0, 0, 64, 48))
	img.Set(1, 1, color.RGBA{200, 10, 10, 255})
	f, err := os.Create(photo)
	if err != nil {
		t.Fatal(err)
	}
	if err := jpeg.Encode(f, img, nil); err != nil {
		t.Fatal(err)
	}
	f.Close()

	ask := func(etag string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodGet, "/api/thumbnail?path=a.jpg&quality=high", nil)
		if etag != "" {
			req.Header.Set("If-None-Match", etag)
		}
		rec := httptest.NewRecorder()
		handleThumbnail(root, nil)(rec, req)
		return rec
	}
	first := ask("")
	etag := first.Header().Get("ETag")
	if first.Code != http.StatusOK || etag == "" || first.Body.Len() == 0 {
		t.Fatalf("first: %d, etag %q, %d bytes", first.Code, etag, first.Body.Len())
	}
	if again := ask(etag); again.Code != http.StatusNotModified || again.Body.Len() != 0 {
		t.Errorf("unchanged: %d, %d bytes", again.Code, again.Body.Len())
	}
	later := time.Now().Add(time.Minute)
	if err := os.Chtimes(photo, later, later); err != nil {
		t.Fatal(err)
	}
	if changed := ask(etag); changed.Code != http.StatusOK {
		t.Errorf("changed photo: %d, want 200", changed.Code)
	}
}
