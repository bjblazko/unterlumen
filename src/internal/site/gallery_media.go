package site

import (
	"encoding/json"
	"fmt"
	"html/template"
	"math"
	"slices"

	"huepattl.de/unterlumen/internal/media"
)

// What the share-link gallery and the website album show the same way: the
// photos, then — under a line and a heading of their own — the videos
// (ADR-0068), and the lightbox that goes through both in that order.

// IsVideo says the item is a video; its file's name tells.
func (item GalleryItem) IsVideo() bool { return media.IsVideo(item.Filename) }

// CountVideos is how many of an album's files are videos.
func CountVideos(photos []Photo) int {
	n := 0
	for _, p := range photos {
		if media.IsVideo(p.Filename) {
			n++
		}
	}
	return n
}

// CoverThumb is the picture that stands for an album: its first photo's
// thumbnail, or the still frame of its first video when it has no photo.
func CoverThumb(items []GalleryItem) string {
	for _, it := range items {
		if !it.IsVideo() {
			return it.ThumbFilename
		}
	}
	if len(items) == 0 {
		return ""
	}
	return items[0].ThumbFilename
}

// galleryEntry is one file of the lightbox, in the page's ul-photos list.
type galleryEntry struct {
	Full  string `json:"full"`
	Thumb string `json:"thumb"`
	Video bool   `json:"video,omitempty"`
}

// galleryFigure is one tile of the page.
type galleryFigure struct {
	Index       int
	Thumb       string
	Loading     string // "eager" or "lazy"
	Alt         string
	ThumbWidth  int // 0 = omit width/height attrs
	ThumbHeight int
	Video       bool
	Length      string // a video's, "" when not known
}

// Ratio is width by height, 0 when not known.
func (f galleryFigure) Ratio() float64 {
	if f.ThumbWidth <= 0 || f.ThumbHeight <= 0 {
		return 0
	}
	return math.Round(float64(f.ThumbWidth)/float64(f.ThumbHeight)*1000) / 1000
}

// galleryMedia is a page's photos and videos, ready for its template.
type galleryMedia struct {
	Photos, Videos []galleryFigure
	PhotosJSON     template.JS
}

// Both says the page has photos and videos, and so needs the line between.
func (m galleryMedia) Both() bool { return len(m.Photos) > 0 && len(m.Videos) > 0 }

// PhotoCount and VideoCount are the counts in words.
func (m galleryMedia) PhotoCount() string { return countOf(len(m.Photos), "photo") }
func (m galleryMedia) VideoCount() string { return countOf(len(m.Videos), "video") }

// DownloadLabel names what the ZIP holds.
func (m galleryMedia) DownloadLabel() string {
	switch {
	case m.Both():
		return "Download all"
	case len(m.Videos) > 0:
		return "Download all videos"
	}
	return "Download all photos"
}

// figuresPerRow is how many tiles stand side by side on a wide page.
const figuresPerRow = 2

// PhotoRows and VideoRows are the tiles in the rows they are shown in.
func (m galleryMedia) PhotoRows() [][]galleryFigure {
	return slices.Collect(slices.Chunk(m.Photos, figuresPerRow))
}
func (m galleryMedia) VideoRows() [][]galleryFigure {
	return slices.Collect(slices.Chunk(m.Videos, figuresPerRow))
}

func countOf(n int, word string) string {
	if n == 1 {
		return "1 " + word
	}
	return fmt.Sprintf("%d %ss", n, word)
}

// countPhotosAndVideos writes what an album holds; photos alone are named
// even when there are none.
func countPhotosAndVideos(photos, videos int, join string) string {
	switch {
	case videos == 0:
		return countOf(photos, "photo")
	case photos == 0:
		return countOf(videos, "video")
	}
	return countOf(photos, "photo") + join + countOf(videos, "video")
}

func buildGalleryMedia(title string, items []GalleryItem) galleryMedia {
	var photos, videos []GalleryItem
	for _, it := range items {
		if it.IsVideo() {
			videos = append(videos, it)
		} else {
			photos = append(photos, it)
		}
	}
	entries := make([]galleryEntry, 0, len(items))
	figures := func(group []GalleryItem, kind string) []galleryFigure {
		out := make([]galleryFigure, 0, len(group))
		for i, it := range group {
			w, h := it.thumbDimensions()
			f := galleryFigure{
				Index: len(entries), Thumb: it.ThumbFilename, Loading: "lazy",
				Alt:        fmt.Sprintf("%s – %s %d of %d", title, kind, i+1, len(group)),
				ThumbWidth: w, ThumbHeight: h,
				Video: it.IsVideo(), Length: clockLength(it.Duration),
			}
			if f.Index < 2 {
				f.Loading = "eager"
			}
			out = append(out, f)
			entries = append(entries, galleryEntry{Full: it.Filename, Thumb: it.ThumbFilename, Video: f.Video})
		}
		return out
	}
	m := galleryMedia{Photos: figures(photos, "Photo"), Videos: figures(videos, "Video")}
	list, _ := json.Marshal(entries)
	m.PhotosJSON = template.JS(list)
	return m
}

// describe is the page's meta description.
func (m galleryMedia) describe(dateStr string) string {
	s := "A collection of " + countPhotosAndVideos(len(m.Photos), len(m.Videos), " and ")
	if dateStr != "" {
		s += ", " + dateStr
	}
	return s + "."
}

// clockLength writes seconds as "0:42" or "1:02:03", "" when not known.
func clockLength(seconds float64) string {
	s := int(math.Round(seconds))
	if s <= 0 {
		return ""
	}
	if s >= 3600 {
		return fmt.Sprintf("%d:%02d:%02d", s/3600, s%3600/60, s%60)
	}
	return fmt.Sprintf("%d:%02d", s/60, s%60)
}

// galleryMainHTML is the photos and the videos of a page whose data has its
// galleryMedia as .Media.
const galleryMainHTML = `{{define "rows"}}{{range .}}<div class="row">
{{range .}}<figure data-index="{{.Index}}"{{with .Ratio}} style="flex-grow: {{.}}"{{end}}>
  <img src="{{.Thumb}}" loading="{{.Loading}}" alt="{{.Alt}}"{{if .ThumbWidth}} width="{{.ThumbWidth}}" height="{{.ThumbHeight}}"{{end}}>
  {{- if .Video}}<span class="video-mark"><svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><path d="M1.5 0.5v9l8-4.5z"/></svg>{{.Length}}</span>{{end}}
</figure>
{{end}}</div>
{{end}}{{end}}<main id="gallery">
{{- if .Media.Photos}}
<div class="gallery">
{{template "rows" .Media.PhotoRows}}</div>
{{- end}}
{{- if .Media.Videos}}
<section id="videos"{{if .Media.Both}} class="videos-below"{{end}}>
{{- if .Media.Both}}
<h2>Videos</h2>
{{- end}}
<div class="gallery">
{{template "rows" .Media.VideoRows}}</div>
</section>
{{- end}}
</main>`

// galleryRowsCSS lays the tiles out row by row, so that a page reads like a
// comic. A tile grows by its proportions, which makes the two of a row
// equally high and crops neither; one left over keeps to its half.
const galleryRowsCSS = `/* --- Rows of photos --- */
.gallery .row { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 12px; }
.gallery figure {
  flex: 1 1 0;
  min-width: 0;
  margin: 0;
  cursor: pointer;
  overflow: hidden;
  border-radius: 2px;
  background: var(--card-bg);
}
.gallery figure:only-child { max-width: calc(50% - 6px); }
.gallery figure:hover img { opacity: 0.88; }
.gallery img { display: block; width: 100%; height: auto; transition: opacity 0.15s; }
@media (max-width: 540px) {
  .gallery .row { display: block; margin: 0; }
  .gallery .row figure { max-width: none; margin-bottom: 12px; }
}
`

// lightboxVideoHTML is the lightbox's player, beside its #lb-img.
const lightboxVideoHTML = `<video id="lb-video" controls playsinline preload="metadata" hidden></video>`

// galleryVideoCSS styles both; the colours are variables both pages define.
const galleryVideoCSS = `
/* --- Videos --- */
.gallery figure { position: relative; }
.videos-below { margin-top: 2rem; padding-top: 1.5rem; border-top: 1px solid var(--border); }
.videos-below h2 { font-size: 1.1rem; font-weight: 500; color: var(--heading); margin-bottom: 1rem; }
.video-mark {
  position: absolute; left: 8px; bottom: 8px;
  display: inline-flex; align-items: center; gap: 6px;
  padding: 4px 8px; border-radius: 2px;
  background: rgba(0,0,0,0.65); color: #fff;
  font-size: 0.75rem; line-height: 1.2; font-variant-numeric: tabular-nums;
  pointer-events: none;
}
.video-jump { color: var(--text-dim); font-size: 0.85rem; text-underline-offset: 3px; }
.video-jump:hover { color: var(--text); }
#lb-video { max-width: 100%; max-height: calc(100% - 7rem); background: #000; }
#lb-img[hidden], #lb-video[hidden] { display: none; }
@media (pointer: coarse) { #lb.shows-video .lb-nav { display: block; } }
`

// lightboxJS opens a photo or plays a video over the page. The scripts of
// both kinds of page start with it. A page generated before videos were
// published has no #lb-video and lists none.
const lightboxJS = `const photos = JSON.parse(document.getElementById('ul-photos').textContent);
let cur = 0;

function stopVideo() {
  const video = document.getElementById('lb-video');
  if (!video || !video.hasAttribute('src')) return;
  video.pause();
  video.removeAttribute('src');
  video.load();
}

function show(idx) {
  cur = idx;
  const item = photos[idx];
  const img = document.getElementById('lb-img');
  const video = document.getElementById('lb-video');
  stopVideo();
  img.hidden = !!item.video;
  if (video) video.hidden = !item.video;
  document.getElementById('lb').classList.toggle('shows-video', !!item.video);
  if (item.video) {
    img.removeAttribute('src');
    video.poster = item.thumb;
    video.src = item.full;
  } else {
    img.src = item.full;
  }
  document.getElementById('lb-counter').textContent = (idx + 1) + ' / ' + photos.length;
}

// A click on a video's tile asks to see it, so it plays; one reached with
// the arrows waits for its play button.
function openLightbox(idx) {
  show(idx);
  document.getElementById('lb').classList.add('open');
  document.body.style.overflow = 'hidden';
  if (photos[idx].video) document.getElementById('lb-video').play().catch(() => {});
}

function closeLightbox() {
  document.getElementById('lb').classList.remove('open');
  document.getElementById('lb-img').removeAttribute('src');
  stopVideo();
  document.body.style.overflow = '';
}

function prev() { show((cur - 1 + photos.length) % photos.length); }
function next() { show((cur + 1) % photos.length); }

document.getElementById('lb-close').addEventListener('click', closeLightbox);
document.getElementById('lb-prev').addEventListener('click', prev);
document.getElementById('lb-next').addEventListener('click', next);
document.getElementById('lb').addEventListener('click', e => { if (e.target === e.currentTarget) closeLightbox(); });

document.addEventListener('keydown', e => {
  if (!document.getElementById('lb').classList.contains('open')) return;
  if (e.key === 'Escape') { e.preventDefault(); closeLightbox(); }
  // In the player itself the arrows wind the video.
  if (e.target.id === 'lb-video') return;
  if (e.key === 'ArrowLeft')  { e.preventDefault(); prev(); }
  if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
});

document.querySelectorAll('#gallery figure').forEach(fig => {
  fig.addEventListener('click', () => openLightbox(parseInt(fig.dataset.index, 10)));
});
`
