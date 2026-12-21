package publish

import (
	"archive/zip"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"huepattl.de/unterlumen/internal/channels"
	lib "huepattl.de/unterlumen/internal/library"
	"huepattl.de/unterlumen/internal/media"
	"huepattl.de/unterlumen/internal/site"
)

// seedPhotoAndVideo is a library with trip.jpg and trip.avi, a video no
// browser plays: the two share a name, as a camera's may.
func seedPhotoAndVideo(t *testing.T, mgr *lib.Manager) (libID, source string) {
	t.Helper()
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg is not installed")
	}
	source = t.TempDir()
	l, err := mgr.CreateLibrary("Trip", "", source)
	if err != nil {
		t.Fatal(err)
	}
	writeTestJPEG(t, filepath.Join(source, "trip.jpg"), 40, 30)
	if out, err := exec.Command("ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=d=2:s=320x240:r=10",
		"-c:v", "mpeg4", filepath.Join(source, "trip.avi")).CombinedOutput(); err != nil {
		t.Fatalf("make the video: %v %s", err, out)
	}
	store, err := mgr.OpenStore(l.ID)
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()
	for id, ext := range map[string]string{"photo": "jpg", "video": "avi"} {
		name := "trip." + ext
		if err := store.UpsertPhoto(id, filepath.Join(source, name), name, 4, time.Now(), "{}", "", "", ext); err != nil {
			t.Fatal(err)
		}
	}
	return l.ID, source
}

func publishTrip(t *testing.T, mux *http.ServeMux, draftStore *channels.DraftStore, slug, libID string) string {
	t.Helper()
	draft, err := draftStore.Create(slug, channels.DraftTarget{Title: "Trip"}, []channels.DraftPhoto{
		{LibraryID: libID, PhotoID: "video", Video: true}, {LibraryID: libID, PhotoID: "photo"}})
	if err != nil {
		t.Fatal(err)
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest("POST", "/api/channels/"+slug+"/drafts/"+draft.ID+"/generate", strings.NewReader("{}")))
	if body := rec.Body.String(); !strings.Contains(body, `"complete":true`) || !strings.Contains(body, `"video":"trip.avi"`) {
		t.Fatalf("publish: %s", body)
	}
	return rec.Body.String()
}

func checkTripFolder(t *testing.T, dir string, photos []site.Photo) {
	t.Helper()
	if len(photos) != 2 {
		t.Fatalf("photos = %+v", photos)
	}
	for _, p := range photos {
		for _, f := range []string{p.Filename, p.ThumbFilename} {
			if _, err := os.Stat(filepath.Join(dir, f)); err != nil {
				t.Errorf("missing: %v", err)
			}
		}
	}
	video := photos[0]
	if !strings.HasSuffix(video.Filename, "_trip.mp4") || !strings.HasSuffix(video.ThumbFilename, "_trip.mp4.jpg") || video.Duration != 2 {
		t.Errorf("video = %+v", video)
	}
	if w, h := readImageDimensions(filepath.Join(dir, video.ThumbFilename)); w != 320 || h != 240 {
		t.Errorf("still frame is %dx%d", w, h)
	}
	z, err := zip.OpenReader(filepath.Join(dir, "photos.zip"))
	if err != nil {
		t.Fatal(err)
	}
	defer z.Close()
	if len(z.File) != 2 {
		t.Errorf("the ZIP holds %d files, want 2", len(z.File))
	}
}

func TestGenerateDraft_GalleryWithAVideo(t *testing.T) {
	mux, mgr, chStore, draftStore := setupGenerateTestMux(t)
	ch := &channels.Channel{Slug: "share", Name: "Share", Format: "jpeg", Quality: 85, GalleryExport: true}
	if err := chStore.Save(ch); err != nil {
		t.Fatal(err)
	}
	libID, source := seedPhotoAndVideo(t, mgr)
	publishTrip(t, mux, draftStore, "share", libID)

	items, err := collectGalleryItems(ch, chStore)
	if err != nil || len(items) != 1 || items[0].PhotoCount != 2 || items[0].VideoCount != 1 {
		t.Fatalf("overview = %+v %v", items, err)
	}
	dir := filepath.Join(chStore.OutputDir("share"), items[0].PostID)
	gs, err := site.LoadGalleryState(filepath.Join(dir, "gallery.json"))
	if err != nil {
		t.Fatal(err)
	}
	checkTripFolder(t, dir, gs.Photos)

	// The original is as it was, and the record is beside it.
	if pubs, err := media.ReadSidecar(filepath.Join(source, "trip.avi")); err != nil || len(pubs) == 0 {
		t.Errorf("no publication recorded: %v", err)
	}

	// A page built again from what is stored keeps the video's length.
	if err := regenerateGalleryFolder(dir, gs); err != nil {
		t.Fatal(err)
	}
	html, _ := os.ReadFile(filepath.Join(dir, "index.html"))
	if !strings.Contains(string(html), `width="320" height="240"`) || !strings.Contains(string(html), "0:02</span>") {
		t.Error("the page built again lost the video's size or length")
	}
}

func TestGenerateDraft_WebsiteWithAVideoComesBackAfterItsFolderIsGone(t *testing.T) {
	mux, mgr, chStore, draftStore := setupGenerateTestMux(t)
	ch := &channels.Channel{Slug: "web", Name: "Web", Format: "jpeg", Quality: 85, SiteExport: true}
	if err := chStore.Save(ch); err != nil {
		t.Fatal(err)
	}
	libID, _ := seedPhotoAndVideo(t, mgr)
	publishTrip(t, mux, draftStore, "web", libID)

	albums, err := site.NewStore(chStore, "web").List()
	if err != nil || len(albums) != 1 {
		t.Fatalf("albums = %+v %v", albums, err)
	}
	album := albums[0]
	siteDir := filepath.Join(chStore.OutputDir("web"), "site")
	dir := filepath.Join(siteDir, "albums", album.Slug)
	checkTripFolder(t, dir, album.Photos)

	// The cover is the photo, though the video was collected first.
	if w, _ := readImageDimensions(filepath.Join(dir, "cover.jpg")); w != 700 {
		t.Errorf("the cover is %d wide, want the photo's 700", w)
	}

	os.RemoveAll(dir) //nolint:errcheck
	regenerateSiteAlbum(&album, siteDir, ch, mgr, site.NavContext{})
	checkTripFolder(t, dir, album.Photos)

	// What the sidecars alone say names the same files.
	if got := exportedFilename(ch, album.PublishedAt, "/x/trip.avi"); got != album.Photos[0].Filename {
		t.Errorf("rebuilt name = %q, want %q", got, album.Photos[0].Filename)
	}
}
