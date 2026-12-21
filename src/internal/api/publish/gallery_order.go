package publish

import (
	"path/filepath"
	"sort"

	lib "huepattl.de/unterlumen/internal/library"
	"huepattl.de/unterlumen/internal/site"
)

// A gallery reads like a comic, row by row from the oldest photo to the
// newest (ADR-0069).

// fillTakenDates gives the photos that lack their capture time the one the
// libraries know: those published before it was recorded. A photo whose
// original is in no library stays without.
func fillTakenDates(mgr *lib.Manager, photos []site.Photo) {
	missing := map[int]bool{}
	for i, p := range photos {
		if p.TakenAt == "" && p.PhotoID != "" {
			missing[i] = true
		}
	}
	if len(missing) == 0 || mgr == nil {
		return
	}
	libs, err := mgr.ListLibraries()
	if err != nil {
		return
	}
	for _, l := range libs {
		if len(missing) == 0 {
			return
		}
		store, err := mgr.OpenStore(l.ID)
		if err != nil {
			continue
		}
		for i := range missing {
			if taken := store.PhotoTakenAt(photos[i].PhotoID); taken != "" {
				photos[i].TakenAt = taken
				delete(missing, i)
			}
		}
		store.Close()
	}
}

// orderPhotos puts the photos in the order they were taken, dates filled in
// first. It says whether anything changed.
func orderPhotos(mgr *lib.Manager, photos []site.Photo) bool {
	before := append([]site.Photo(nil), photos...)
	fillTakenDates(mgr, photos)
	sort.SliceStable(photos, func(i, j int) bool { return takenBefore(photos[i].TakenAt, photos[j].TakenAt) })
	for i := range photos {
		if photos[i] != before[i] {
			return true
		}
	}
	return false
}

func orderItems(items []site.GalleryItem) {
	sort.SliceStable(items, func(i, j int) bool { return takenBefore(items[i].TakenAt, items[j].TakenAt) })
}

// takenBefore compares capture times as the library stores them, to the
// second. Those without one come last and keep their order.
func takenBefore(a, b string) bool {
	if a == "" || b == "" {
		return a != "" && b == ""
	}
	return a[:min(19, len(a))] < b[:min(19, len(b))]
}

// measureItems reads each item's proportions from its thumbnail in dir, which
// is upright whatever the full file's format; the page needs them to make the
// photos of a row equally high.
func measureItems(dir string, items []site.GalleryItem) {
	for i, it := range items {
		for _, name := range []string{it.ThumbFilename, it.Filename} {
			if name == "" {
				continue
			}
			if w, h := readImageDimensions(filepath.Join(dir, name)); w > 0 && h > 0 {
				items[i].Width, items[i].Height = w, h
				break
			}
		}
	}
}
