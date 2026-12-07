package publish

import (
	"archive/zip"
	"bytes"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"huepattl.de/unterlumen/internal/media"
	"huepattl.de/unterlumen/internal/site"
)

// photosFixture is the move fixture's gallery with two photos, their files,
// thumbnails and download, and the routes for its photos.
func photosFixture(t *testing.T) (*moveFixture, string) {
	t.Helper()
	f := newMoveFixture(t)
	dir := filepath.Join(f.chStore.OutputDir("a"), movePost)
	os.MkdirAll(filepath.Join(dir, "thumbs"), 0o755) //nolint:errcheck
	for _, n := range []string{"a_1.jpg", "a_2.jpg"} {
		os.WriteFile(filepath.Join(dir, n), []byte(n), 0o644)           //nolint:errcheck
		os.WriteFile(filepath.Join(dir, "thumbs", n), []byte(n), 0o644) //nolint:errcheck
	}
	site.SaveGalleryState(filepath.Join(dir, "gallery.json"), &site.GalleryState{ //nolint:errcheck
		PostID: movePost, Title: "Paul 2", HasZip: true, PhotoCount: 2, Photos: []site.Photo{
			{PhotoID: "p1", Filename: "a_1.jpg", ThumbFilename: "thumbs/a_1.jpg"},
			{PhotoID: "p2", Filename: "a_2.jpg", ThumbFilename: "thumbs/a_2.jpg"},
		},
	})
	registerGalleryPhotoRoutes(f.mux, f.mgr, f.chStore)
	return f, dir
}

func (f *moveFixture) send(t *testing.T, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	f.mux.ServeHTTP(rec, httptest.NewRequest(method, "/api/channels/a/galleries/"+movePost+path, strings.NewReader(body)))
	return rec
}

func TestTakingAPhotoOutLeavesTheGalleryWithoutIt(t *testing.T) {
	f, dir := photosFixture(t)
	if rec := f.send(t, http.MethodPost, "/remove-photos", `{"files":["a_1.jpg"]}`); rec.Code != http.StatusOK {
		t.Fatalf("status %d: %s", rec.Code, rec.Body)
	}
	gs, _ := site.LoadGalleryState(filepath.Join(dir, "gallery.json"))
	if gs.PhotoCount != 1 || len(gs.Photos) != 1 || gs.Photos[0].Filename != "a_2.jpg" {
		t.Errorf("state %+v", gs)
	}
	for _, p := range []string{"a_1.jpg", "thumbs/a_1.jpg"} {
		if _, err := os.Stat(filepath.Join(dir, p)); !os.IsNotExist(err) {
			t.Errorf("%s still there", p)
		}
	}
	page, _ := os.ReadFile(filepath.Join(dir, "index.html"))
	if bytes.Contains(page, []byte("a_1.jpg")) || !bytes.Contains(page, []byte("a_2.jpg")) {
		t.Error("the page still lists the photo, or lost the other")
	}
	zr, err := zip.OpenReader(filepath.Join(dir, "photos.zip"))
	if err != nil {
		t.Fatal(err)
	}
	defer zr.Close()
	if len(zr.File) != 1 || zr.File[0].Name != "a_2.jpg" {
		t.Errorf("zip holds %d files", len(zr.File))
	}
	// p1 is the fixture's library photo: its sidecar no longer records the album.
	if pubs, _ := media.ReadSidecar(f.photoPath); len(pubs) != 0 {
		t.Errorf("sidecar still records %+v", pubs)
	}
}

func TestTakingOutRefusesWhatIsNotTheGallerys(t *testing.T) {
	f, dir := photosFixture(t)
	if rec := f.send(t, http.MethodPost, "/remove-photos", `{"files":["nope.jpg"]}`); rec.Code != http.StatusBadRequest {
		t.Errorf("unknown photo: status %d", rec.Code)
	}
	// A gallery.json that names a file outside the gallery's folder.
	outside := filepath.Join(filepath.Dir(dir), "keep.jpg")
	os.WriteFile(outside, []byte("keep"), 0o644) //nolint:errcheck
	gs, _ := site.LoadGalleryState(filepath.Join(dir, "gallery.json"))
	gs.Photos = append(gs.Photos, site.Photo{Filename: "../keep.jpg"})
	site.SaveGalleryState(filepath.Join(dir, "gallery.json"), gs) //nolint:errcheck
	if rec := f.send(t, http.MethodPost, "/remove-photos", `{"files":["../keep.jpg"]}`); rec.Code != http.StatusBadRequest {
		t.Errorf("outside file: status %d", rec.Code)
	}
	if _, err := os.Stat(outside); err != nil {
		t.Error("a file outside the gallery was deleted")
	}
}

func TestGalleryThumbsAreServedOnlyForItsPhotos(t *testing.T) {
	f, _ := photosFixture(t)
	if rec := f.send(t, http.MethodGet, "/thumbs/a_2.jpg", ""); rec.Code != http.StatusOK || rec.Body.String() != "a_2.jpg" {
		t.Errorf("listed thumb: %d %q", rec.Code, rec.Body)
	}
	if rec := f.send(t, http.MethodGet, "/thumbs/other.jpg", ""); rec.Code != http.StatusNotFound {
		t.Errorf("unlisted thumb: %d", rec.Code)
	}
	if rec := f.send(t, http.MethodGet, "/photos", ""); !strings.Contains(rec.Body.String(), `"file":"a_1.jpg"`) {
		t.Errorf("photos: %s", rec.Body)
	}
}
