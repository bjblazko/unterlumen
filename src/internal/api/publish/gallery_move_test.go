package publish

import (
	"bytes"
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
	"huepattl.de/unterlumen/internal/media"
	"huepattl.de/unterlumen/internal/site"
)

// moveFixture is two share-link destinations on one host and folder, a
// third on another, and one gallery of the first with one photo in a
// library and a draft waiting to be added to it.
type moveFixture struct {
	mgr        *lib.Manager
	chStore    *channels.Store
	draftStore *channels.DraftStore
	libID      string
	photoPath  string
	mux        *http.ServeMux
}

const movePost = "0123456789abcdef01234567"

func newMoveFixture(t *testing.T) *moveFixture {
	t.Helper()
	dir := t.TempDir()
	f := &moveFixture{chStore: channels.NewStore(dir, dir)}
	f.draftStore = channels.NewDraftStore(f.chStore)
	rsync := func(path string) map[string]string {
		return map[string]string{"host": "fotos.example.org", "user": "me", "remotePath": path}
	}
	for _, ch := range []*channels.Channel{
		{Slug: "a", Name: "Birthday", Handler: "rsync", HandlerConfig: rsync("/srv/fotos/"), GalleryExport: true},
		{Slug: "b", Name: "Fotoshare", Handler: "rsync", HandlerConfig: rsync("/srv/fotos"), GalleryExport: true},
		{Slug: "c", Name: "Elsewhere", Handler: "rsync", HandlerConfig: rsync("/srv/other"), GalleryExport: true},
	} {
		ch.Format, ch.Quality = "jpeg", 80
		if err := f.chStore.Save(ch); err != nil {
			t.Fatal(err)
		}
	}

	var err error
	if f.mgr, err = lib.NewManager(t.TempDir()); err != nil {
		t.Fatal(err)
	}
	source := t.TempDir()
	f.photoPath = filepath.Join(source, "p1.jpg")
	writeTestJPEG(t, f.photoPath, 40, 30)
	if err := media.AppendPublication(f.photoPath, media.Publication{Channel: "a", PostID: movePost, GalleryTitle: "Paul 2", PublishedAt: time.Now()}); err != nil {
		t.Fatal(err)
	}
	l, err := f.mgr.CreateLibrary("Photos", "", source)
	if err != nil {
		t.Fatal(err)
	}
	f.libID = l.ID
	store, _ := f.mgr.OpenStore(l.ID)
	store.UpsertPhoto("p1", f.photoPath, "p1.jpg", 4, time.Now(), "{}", "", "", "jpeg") //nolint:errcheck
	store.ApplySidecarPublications("p1", f.photoPath)                                   //nolint:errcheck
	store.Close()

	galleryDir := filepath.Join(f.chStore.OutputDir("a"), movePost)
	os.MkdirAll(galleryDir, 0o755)                                                       //nolint:errcheck
	os.WriteFile(filepath.Join(galleryDir, "index.html"), []byte("<html>"), 0o644)       //nolint:errcheck
	site.SaveGalleryState(filepath.Join(galleryDir, "gallery.json"), &site.GalleryState{ //nolint:errcheck
		PostID: movePost, Title: "Paul 2", Photos: []site.Photo{{PhotoID: "p1"}},
	})
	d, err := f.draftStore.Create("a", channels.DraftTarget{PostID: movePost}, []channels.DraftPhoto{{LibraryID: l.ID, PhotoID: "p1"}})
	if err != nil {
		t.Fatal(err)
	}
	store, _ = f.mgr.OpenStore(l.ID)
	store.UpsertMeta("p1", "pending:a", d.ID)           //nolint:errcheck
	store.UpsertMeta("p1", "pending:a:"+d.ID, "Paul 2") //nolint:errcheck
	store.Close()

	f.mux = http.NewServeMux()
	registerMoveRoutes(f.mux, f.mgr, f.chStore, f.draftStore)
	return f
}

func (f *moveFixture) do(t *testing.T, method, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, "/api/channels/a/galleries/"+movePost+"/move", bytes.NewBufferString(body))
	rec := httptest.NewRecorder()
	f.mux.ServeHTTP(rec, req)
	return rec
}

func TestMovePlanOffersOnlyTheSameUploadFolder(t *testing.T) {
	f := newMoveFixture(t)
	rec := f.do(t, http.MethodGet, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status %d: %s", rec.Code, rec.Body)
	}
	var plan movePlan
	json.Unmarshal(rec.Body.Bytes(), &plan) //nolint:errcheck
	if plan.Photos != 1 || plan.Drafts != 1 {
		t.Errorf("plan counts %+v", plan)
	}
	reasons := map[string]string{}
	for _, tg := range plan.Targets {
		reasons[tg.Slug] = tg.Reason
	}
	if reasons["b"] != "" {
		t.Errorf("b shares host and folder (a trailing slash aside) but is refused: %s", reasons["b"])
	}
	if !strings.Contains(reasons["c"], "another host or folder") {
		t.Errorf("c uploads elsewhere but is offered: %q", reasons["c"])
	}
}

func TestMoveGalleryCarriesEverythingAndLeavesNothingBehind(t *testing.T) {
	f := newMoveFixture(t)
	rec := f.do(t, http.MethodPost, `{"to":"b"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status %d: %s", rec.Code, rec.Body)
	}
	var result map[string]any
	json.Unmarshal(rec.Body.Bytes(), &result) //nolint:errcheck
	if result["photosNotReached"].(float64) != 0 || result["sourceEmpty"] != true {
		t.Errorf("result %v", result)
	}

	if _, err := os.Stat(filepath.Join(f.chStore.OutputDir("a"), movePost)); !os.IsNotExist(err) {
		t.Error("the gallery's folder is still in the old destination")
	}
	if gs, _ := site.LoadGalleryState(filepath.Join(f.chStore.OutputDir("b"), movePost, "gallery.json")); gs == nil || gs.Title != "Paul 2" {
		t.Errorf("the new destination has no gallery state: %+v", gs)
	}
	pubs, _ := media.ReadSidecar(f.photoPath)
	if len(pubs) != 1 || pubs[0].Channel != "b" || pubs[0].PostID != movePost {
		t.Errorf("sidecar records %+v", pubs)
	}

	store, _ := f.mgr.OpenStore(f.libID)
	entries, _ := store.GetMeta("p1")
	store.Close()
	keys := map[string]string{}
	for _, e := range entries {
		keys[e.Key] = e.Value
		if strings.HasPrefix(e.Key, "built:a") || strings.HasPrefix(e.Key, "pending:a") {
			t.Errorf("still names the old destination: %s", e.Key)
		}
	}
	for _, k := range []string{"built:b", "built:b:" + movePost, "pending:b"} {
		if keys[k] == "" {
			t.Errorf("missing %s", k)
		}
	}

	drafts, _ := f.draftStore.List("b")
	if len(drafts) != 1 || drafts[0].Target.PostID != movePost {
		t.Errorf("the draft did not follow: %+v", drafts)
	}
	if left, _ := f.draftStore.List("a"); len(left) != 0 {
		t.Errorf("drafts left behind: %+v", left)
	}
}

func TestMoveGalleryRefusesAnotherFolder(t *testing.T) {
	f := newMoveFixture(t)
	if rec := f.do(t, http.MethodPost, `{"to":"c"}`); rec.Code != http.StatusConflict {
		t.Errorf("status %d, want 409: %s", rec.Code, rec.Body)
	}
	if _, err := os.Stat(filepath.Join(f.chStore.OutputDir("a"), movePost, "gallery.json")); err != nil {
		t.Error("a refused move touched the gallery")
	}
}

func TestMovePublicationKeepsOneRecordAndOthersAlone(t *testing.T) {
	path := filepath.Join(t.TempDir(), "p.jpg")
	writeTestJPEG(t, path, 10, 10)
	now := time.Now()
	for _, p := range []media.Publication{
		{Channel: "a", PostID: "x", GalleryTitle: "X", PublishedAt: now},
		{Channel: "b", PostID: "x", GalleryTitle: "X", PublishedAt: now},
		{Channel: "a", PostID: "y", GalleryTitle: "Y", PublishedAt: now},
	} {
		if err := media.AppendPublication(path, p); err != nil {
			t.Fatal(err)
		}
	}
	if err := media.MovePublication(path, "a", "b", "x"); err != nil {
		t.Fatal(err)
	}
	pubs, _ := media.ReadSidecar(path)
	var got []string
	for _, p := range pubs {
		got = append(got, p.Channel+":"+p.PostID)
	}
	if strings.Join(got, ",") != "b:x,a:y" {
		t.Errorf("publications %v, want b:x,a:y", got)
	}
}

// gallery.json is a file on disk; the folders a move touches come from the
// checked gallery ID in the address, never from the postID written inside.
func TestMoveTakesTheFolderFromTheAddressNotTheStatefile(t *testing.T) {
	f := newMoveFixture(t)
	statePath := filepath.Join(f.chStore.OutputDir("a"), movePost, "gallery.json")
	gs, _ := site.LoadGalleryState(statePath)
	gs.PostID = "../../escape"
	site.SaveGalleryState(statePath, gs) //nolint:errcheck

	if rec := f.do(t, http.MethodPost, `{"to":"b"}`); rec.Code != http.StatusOK {
		t.Fatalf("status %d: %s", rec.Code, rec.Body)
	}
	if _, err := os.Stat(filepath.Join(f.chStore.OutputDir("b"), movePost, "gallery.json")); err != nil {
		t.Errorf("the gallery did not arrive under its own ID: %v", err)
	}
	if _, err := os.Stat(filepath.Join(f.chStore.OutputDir("b"), "..", "..", "escape")); err == nil {
		t.Error("a postID in gallery.json moved a folder out of the output folder")
	}
}

// Two photos of one name in one gallery wrote one file.
func TestFreeExportNameKeepsTwoPhotosOfOneName(t *testing.T) {
	dir := t.TempDir()
	if n := freeExportName(dir, "web_20260101T000000Z_IMG_0001", ".jpg"); n != "web_20260101T000000Z_IMG_0001.jpg" {
		t.Errorf("first %s", n)
	}
	os.WriteFile(filepath.Join(dir, "web_20260101T000000Z_IMG_0001.jpg"), nil, 0o644) //nolint:errcheck
	if n := freeExportName(dir, "web_20260101T000000Z_IMG_0001", ".jpg"); n != "web_20260101T000000Z_IMG_0001_2.jpg" {
		t.Errorf("second %s", n)
	}
}
