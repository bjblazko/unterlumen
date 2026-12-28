package publish

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"huepattl.de/unterlumen/internal/channels"
	lib "huepattl.de/unterlumen/internal/library"
	"huepattl.de/unterlumen/internal/site"
)

// deletionFixture is a library of two photos, both in a share-link gallery
// and in an album of a website, whose cover is the first.
type deletionFixture struct {
	mux     *http.ServeMux
	chStore *channels.Store
	root    string
	libID   string
	ids     []string
	album   string // the album's folder
}

func newDeletionFixture(t *testing.T) *deletionFixture {
	t.Helper()
	root, _ := filepath.EvalSymlinks(t.TempDir())
	dir := t.TempDir()
	f := &deletionFixture{mux: http.NewServeMux(), chStore: channels.NewStore(dir, dir), root: root}
	for _, ch := range []*channels.Channel{
		{Slug: "share", Name: "Share", Format: "jpeg", Quality: 80, GalleryExport: true},
		{Slug: "web", Name: "Web", Format: "jpeg", Quality: 80, SiteExport: true, SiteTitle: "Web"},
	} {
		if err := f.chStore.Save(ch); err != nil {
			t.Fatal(err)
		}
	}
	mgr, err := lib.NewManager(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	l, err := mgr.CreateLibrary("Photos", "", root)
	if err != nil {
		t.Fatal(err)
	}
	f.libID = l.ID
	var photos []site.Photo
	for i, name := range []string{"one", "two"} {
		path := filepath.Join(root, name+".jpg")
		writeTestJPEG(t, path, 40+i, 30)
		mgr.IndexFilesSync(l.ID, []string{path})
		store, _ := mgr.OpenStore(l.ID)
		id, _, _, _, _ := store.GetPathCache(path)
		for _, k := range []string{"built:web", "built:web:alb"} {
			store.UpsertMeta(id, k, "x") //nolint:errcheck
		}
		f.ids = append(f.ids, id)
		photos = append(photos, site.Photo{PhotoID: id, Filename: name + ".jpg", ThumbFilename: "thumbs/" + name + ".jpg"})
	}
	album := site.Album{PostID: "alb", Slug: "summer", Title: "Summer", PublishedAt: time.Now(), PhotoCount: 2, CoverFile: "cover.jpg", HasZip: true, Photos: photos}
	if err := site.NewStore(f.chStore, "web").Upsert(album); err != nil {
		t.Fatal(err)
	}
	f.album = filepath.Join(f.chStore.OutputDir("web"), "site", "albums", "summer")
	share := filepath.Join(f.chStore.OutputDir("share"), movePost)
	for _, d := range []string{f.album, share} {
		os.MkdirAll(filepath.Join(d, "thumbs"), 0o755) //nolint:errcheck
		for i, p := range photos {
			writeTestJPEG(t, filepath.Join(d, p.Filename), 40+i, 30)
			writeTestJPEG(t, filepath.Join(d, p.ThumbFilename), 20+i, 15)
		}
	}
	writeTestJPEG(t, filepath.Join(f.album, "cover.jpg"), 20, 15)
	if err := site.SaveGalleryState(filepath.Join(share, "gallery.json"), &site.GalleryState{PostID: movePost, Title: "Christmas", PhotoCount: 2, Photos: photos}); err != nil {
		t.Fatal(err)
	}
	Handle(f.mux, mgr, f.chStore, channels.NewDraftStore(f.chStore), root)
	return f
}

func (f *deletionFixture) post(path string, body any) *httptest.ResponseRecorder {
	data, _ := json.Marshal(body)
	rec := httptest.NewRecorder()
	f.mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, path, strings.NewReader(string(data))))
	return rec
}

// However Marked for deletion names a photo, the galleries that hold it are
// found; a photo in none is not asked about.
func TestGalleriesHoldingWhatIsToBeDeleted(t *testing.T) {
	f := newDeletionFixture(t)
	for name, body := range map[string]any{
		"library photo":    map[string]any{"photos": []map[string]string{{"libID": f.libID, "photoID": f.ids[0]}}},
		"absolute path":    map[string]any{"paths": []string{filepath.Join(f.root, "one.jpg")}},
		"path in Folders":  map[string]any{"files": []string{"one.jpg"}},
		"named repeatedly": map[string]any{"files": []string{"one.jpg"}, "paths": []string{filepath.Join(f.root, "one.jpg")}},
	} {
		var got []holdingGallery
		json.Unmarshal(f.post("/api/channels/galleries/holding", body).Body.Bytes(), &got) //nolint:errcheck
		if len(got) != 2 {
			t.Errorf("%s: %+v, want the gallery and the album", name, got)
		}
		for _, g := range got {
			if len(g.Files) != 1 || g.Files[0] != "one.jpg" || g.Title == "" || g.PostID == "" {
				t.Errorf("%s: %+v", name, g)
			}
		}
	}
	if body := f.post("/api/channels/galleries/holding", map[string]any{"files": []string{"other.jpg"}}).Body.String(); strings.TrimSpace(body) != "[]" {
		t.Errorf("a photo in no gallery: %s", body)
	}
}

// A photo taken out of a website album leaves the register, the folder, the
// page and the cover; the album goes with its last photo.
func TestTakingAPhotoOutOfAWebsiteAlbum(t *testing.T) {
	f := newDeletionFixture(t)
	const url = "/api/channels/web/galleries/alb/remove-photos"
	if rec := f.post(url, map[string]any{"files": []string{"one.jpg"}}); rec.Code != http.StatusOK {
		t.Fatalf("status %d: %s", rec.Code, rec.Body)
	}
	albums, _ := site.NewStore(f.chStore, "web").List()
	if len(albums) != 1 || len(albums[0].Photos) != 1 || albums[0].Photos[0].Filename != "two.jpg" {
		t.Fatalf("register %+v", albums)
	}
	for _, n := range []string{"one.jpg", "thumbs/one.jpg"} {
		if _, err := os.Stat(filepath.Join(f.album, n)); !os.IsNotExist(err) {
			t.Errorf("%s still there", n)
		}
	}
	page, _ := os.ReadFile(filepath.Join(f.album, "index.html"))
	if strings.Contains(string(page), "one.jpg") || !strings.Contains(string(page), "two.jpg") {
		t.Error("the page still lists the photo, or lost the other")
	}
	cover, _ := os.ReadFile(filepath.Join(f.album, "cover.jpg"))
	if next, _ := os.ReadFile(filepath.Join(f.album, "thumbs", "two.jpg")); string(cover) != string(next) {
		t.Error("the cover still shows the photo taken out")
	}

	if rec := f.post(url, map[string]any{"files": []string{"two.jpg"}}); rec.Code != http.StatusOK {
		t.Fatalf("last photo: %d %s", rec.Code, rec.Body)
	}
	if albums, _ := site.NewStore(f.chStore, "web").List(); len(albums) != 0 {
		t.Errorf("an album without photos stayed: %+v", albums)
	}
}
