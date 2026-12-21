package site

import (
	"strings"
	"testing"
)

func mixedItems() []GalleryItem {
	return []GalleryItem{
		{Filename: "clip.mp4", ThumbFilename: "thumbs/clip.mp4.jpg", Duration: 62.4},
		{Filename: "a.jpg", ThumbFilename: "thumbs/a.jpg"},
		{Filename: "b.jpg", ThumbFilename: "thumbs/b.jpg"},
	}
}

// Photos come first and the videos below a line, whatever order they were
// collected in, and the lightbox goes through them in the order shown.
func TestPagesShowVideosBelowThePhotos(t *testing.T) {
	pages := map[string]string{
		"gallery": string(GenerateGallery("Trip", mixedItems(), GalleryOptions{ZipFilename: "photos.zip"})),
		"album":   string(GenerateAlbum("Trip", "", mixedItems(), GalleryOptions{ZipFilename: "photos.zip"})),
	}
	for name, html := range pages {
		for _, want := range []string{
			`[{"full":"a.jpg","thumb":"thumbs/a.jpg"},{"full":"b.jpg","thumb":"thumbs/b.jpg"},{"full":"clip.mp4","thumb":"thumbs/clip.mp4.jpg","video":true}]`,
			`<section id="videos" class="videos-below">`, `<h2>Videos</h2>`,
			`href="#videos">1 video</a>`, `</svg>1:02</span>`, `alt="Trip – Video 1 of 1"`, `alt="Trip – Photo 2 of 2"`,
			`A collection of 2 photos and 1 video.`, `<video id="lb-video"`, `Download all<`,
		} {
			if !strings.Contains(html, want) {
				t.Errorf("%s: missing %s", name, want)
			}
		}
		if strings.Index(html, "thumbs/b.jpg") > strings.Index(html, "thumbs/clip.mp4.jpg") {
			t.Errorf("%s: the video stands before a photo", name)
		}
	}
}

func TestPagesOfOneKindHaveNoLineAndNoLink(t *testing.T) {
	photos := string(GenerateGallery("Trip", mixedItems()[1:], GalleryOptions{ZipFilename: "z.zip"}))
	videos := string(GenerateGallery("Trip", mixedItems()[:1], GalleryOptions{ZipFilename: "z.zip"}))
	for name, html := range map[string]string{"photos": photos, "videos": videos} {
		for _, not := range []string{`class="videos-below"`, "<h2>Videos", `href="#videos"`} {
			if strings.Contains(html, not) {
				t.Errorf("only %s: has %s", name, not)
			}
		}
	}
	if strings.Contains(photos, `id="videos"`) || !strings.Contains(photos, "Download all photos") {
		t.Error("a page of photos mentions videos")
	}
	if !strings.Contains(videos, `<span class="photo-count">1 video</span>`) || !strings.Contains(videos, "Download all videos") {
		t.Error("a page of videos does not count them")
	}
}

func TestIndexCountsPhotosAndVideosApart(t *testing.T) {
	album := Album{PostID: "p", Title: "Trip", PhotoCount: 3, Photos: []Photo{{Filename: "a.jpg"}, {Filename: "b.jpg"}, {Filename: "c.mp4"}}}
	if html := string(GenerateIndex("S", "", "", []Album{album}, NavContext{})); !strings.Contains(html, "2 photos · 1 video</div>") {
		t.Error("the album card does not count the video apart")
	}
}

func TestCoverThumbPrefersAPhoto(t *testing.T) {
	if got := CoverThumb(mixedItems()); got != "thumbs/a.jpg" {
		t.Errorf("cover = %q", got)
	}
	if got := CoverThumb(mixedItems()[:1]); got != "thumbs/clip.mp4.jpg" {
		t.Errorf("cover of videos alone = %q", got)
	}
}

func TestClockLength(t *testing.T) {
	for s, want := range map[float64]string{0: "", 0.4: "", 2: "0:02", 59.6: "1:00", 3723: "1:02:03"} {
		if got := clockLength(s); got != want {
			t.Errorf("clockLength(%v) = %q, want %q", s, got, want)
		}
	}
}

// The tiles stand in rows of two, read from left to right, each as wide as
// its proportions ask for.
func TestTilesStandInRows(t *testing.T) {
	items := []GalleryItem{{Filename: "1.jpg", Width: 1400, Height: 700}, {Filename: "2.jpg", Width: 1000, Height: 1500}, {Filename: "3.jpg"}}
	for name, html := range map[string]string{
		"gallery": string(GenerateGallery("Trip", items, GalleryOptions{})),
		"album":   string(GenerateAlbum("Trip", "", items, GalleryOptions{})),
	} {
		rows := strings.Split(html, `<div class="row">`)
		if len(rows) != 3 || strings.Count(rows[1], "<figure") != 2 || strings.Count(rows[2], "<figure") != 1 {
			t.Fatalf("%s: %d rows", name, len(rows)-1)
		}
		for _, want := range []string{`data-index="0" style="flex-grow: 2"`, `data-index="1" style="flex-grow: 0.667"`} {
			if !strings.Contains(rows[1], want) {
				t.Errorf("%s: first row lacks %s", name, want)
			}
		}
	}
}
