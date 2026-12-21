package publish

import (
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

// seedDated is a library of photos named after the time they were taken in.
func seedDated(t *testing.T, mgr *lib.Manager, taken map[string]string) string {
	t.Helper()
	source := t.TempDir()
	l, err := mgr.CreateLibrary("Trip", "", source)
	if err != nil {
		t.Fatal(err)
	}
	store, err := mgr.OpenStore(l.ID)
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()
	for id, date := range taken {
		path := filepath.Join(source, id+".jpg")
		writeTestJPEG(t, path, 40, 30)
		if err := store.UpsertPhoto(id, path, id+".jpg", 4, time.Now(), "{}", "", date, "jpg"); err != nil {
			t.Fatal(err)
		}
	}
	return l.ID
}

func photoIDs(photos []site.Photo) string {
	ids := make([]string, len(photos))
	for i, p := range photos {
		ids[i] = p.PhotoID
	}
	return strings.Join(ids, " ")
}

func TestPublishedPhotosStandInTheOrderTheyWereTaken(t *testing.T) {
	for _, kind := range []string{"share", "web"} {
		mux, mgr, chStore, draftStore := setupGenerateTestMux(t)
		ch := &channels.Channel{Slug: kind, Name: kind, Format: "jpeg", Quality: 85, GalleryExport: kind == "share", SiteExport: kind == "web"}
		if err := chStore.Save(ch); err != nil {
			t.Fatal(err)
		}
		libID := seedDated(t, mgr, map[string]string{"old": "2004-05-01T10:07:27", "mid": "2011-01-01T00:00:00", "new": "2024-03-06T12:41:16", "undated": ""})
		publish := func(target channels.DraftTarget, ids ...string) {
			var photos []channels.DraftPhoto
			for _, id := range ids {
				photos = append(photos, channels.DraftPhoto{LibraryID: libID, PhotoID: id})
			}
			draft, err := draftStore.Create(kind, target, photos)
			if err != nil {
				t.Fatal(err)
			}
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest("POST", "/api/channels/"+kind+"/drafts/"+draft.ID+"/generate", strings.NewReader("{}")))
			if !strings.Contains(rec.Body.String(), `"complete":true`) {
				t.Fatalf("publish: %s", rec.Body)
			}
		}
		published := func() (string, []site.Photo) {
			items, err := collectGalleryItems(ch, chStore)
			if err != nil || len(items) != 1 {
				t.Fatalf("galleries = %+v %v", items, err)
			}
			if kind == "web" {
				albums, _ := site.NewStore(chStore, kind).List()
				return items[0].PostID, albums[0].Photos
			}
			gs, err := site.LoadGalleryState(filepath.Join(chStore.OutputDir(kind), items[0].PostID, "gallery.json"))
			if err != nil {
				t.Fatal(err)
			}
			return items[0].PostID, gs.Photos
		}

		publish(channels.DraftTarget{Title: "Trip"}, "undated", "new", "old")
		postID, photos := published()
		if got := photoIDs(photos); got != "old new undated" {
			t.Errorf("%s: order = %s", kind, got)
		}
		// One added later goes where its date puts it.
		publish(channels.DraftTarget{PostID: postID}, "mid")
		if _, photos = published(); photoIDs(photos) != "old mid new undated" {
			t.Errorf("%s: order after adding = %s", kind, photoIDs(photos))
		}
	}
}

// A gallery published before the dates were recorded is put in order when it
// is built again.
func TestRebuildPutsAnOlderGalleryInOrder(t *testing.T) {
	mux, mgr, chStore, _ := setupGenerateTestMux(t)
	mux.HandleFunc("POST /api/channels/{slug}/rebuild-galleries", rebuildGalleries(chStore, mgr))
	if err := chStore.Save(&channels.Channel{Slug: "share", Name: "Share", Format: "jpeg", GalleryExport: true}); err != nil {
		t.Fatal(err)
	}
	seedDated(t, mgr, map[string]string{"old": "2004-05-01T10:07:27", "new": "2024-03-06T12:41:16"})
	dir := filepath.Join(chStore.OutputDir("share"), "g1")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		t.Fatal(err)
	}
	writeTestJPEG(t, filepath.Join(dir, "new.jpg"), 40, 30)
	writeTestJPEG(t, filepath.Join(dir, "old.jpg"), 30, 40)
	statePath := filepath.Join(dir, "gallery.json")
	if err := site.SaveGalleryState(statePath, &site.GalleryState{PostID: "g1", Title: "Trip", PhotoCount: 2,
		Photos: []site.Photo{{PhotoID: "new", Filename: "new.jpg"}, {PhotoID: "old", Filename: "old.jpg"}}}); err != nil {
		t.Fatal(err)
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest("POST", "/api/channels/share/rebuild-galleries", nil))
	gs, err := site.LoadGalleryState(statePath)
	if err != nil || photoIDs(gs.Photos) != "old new" {
		t.Fatalf("order = %+v %v (%s)", gs, err, rec.Body)
	}
	html, _ := os.ReadFile(filepath.Join(dir, "index.html"))
	if !strings.Contains(string(html), `data-index="0" style="flex-grow: 0.75"`) {
		t.Error("the oldest photo does not come first, or its proportions are lost")
	}
}
