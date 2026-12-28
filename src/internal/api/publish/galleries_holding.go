package publish

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"

	"huepattl.de/unterlumen/internal/channels"
	lib "huepattl.de/unterlumen/internal/library"
	"huepattl.de/unterlumen/internal/pathguard"
	"huepattl.de/unterlumen/internal/site"
)

// toDelete names what is about to be deleted, the three ways Marked for
// deletion knows it: library photos, files by absolute path (Duplicates), and
// files or folders relative to the browse boundary (Folders).
type toDelete struct {
	Photos []struct {
		LibID   string `json:"libID"`
		PhotoID string `json:"photoID"`
	} `json:"photos"`
	Paths []string `json:"paths"`
	Files []string `json:"files"`
}

// holdingGallery is a published gallery or website album with the files of it
// whose originals are about to go.
type holdingGallery struct {
	ChannelSlug    string   `json:"channelSlug"`
	ChannelHandler string   `json:"channelHandler,omitempty"`
	PostID         string   `json:"postID"`
	Title          string   `json:"title"`
	Files          []string `json:"files"`
}

// galleriesHolding answers which galleries hold photos that are about to be
// deleted for good. A gallery is built from its own copies, so without the
// question a deleted photo stays online.
func galleriesHolding(mgr *lib.Manager, chStore *channels.Store, root string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var body toDelete
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			http.Error(w, "invalid request body", http.StatusBadRequest)
			return
		}
		out := []holdingGallery{}
		if chStore == nil || mgr == nil {
			writeJSON(w, out)
			return
		}
		galleries, err := publishedPhotos(chStore)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		published := map[string]bool{}
		for _, g := range galleries {
			for _, p := range g.photos {
				if p.PhotoID != "" {
					published[p.PhotoID] = true
				}
			}
		}
		leaving := mgr.LeavingWith(body.absPaths(mgr, root), published)
		for _, g := range galleries {
			for _, p := range g.photos {
				if leaving[p.PhotoID] {
					g.Files = append(g.Files, p.Filename)
				}
			}
			if len(g.Files) > 0 {
				out = append(out, g.holdingGallery)
			}
		}
		writeJSON(w, out)
	}
}

func (d toDelete) absPaths(mgr *lib.Manager, root string) []string {
	paths := append([]string{}, d.Paths...)
	for _, f := range d.Files {
		if abs, ok := pathguard.SafePath(root, f); ok {
			paths = append(paths, abs)
		}
	}
	for _, p := range d.Photos {
		if store, err := mgr.OpenReader(p.LibID); err == nil {
			if hint, _ := store.GetPhotoPathHint(p.PhotoID); hint != "" {
				paths = append(paths, hint)
			}
		}
	}
	return paths
}

type galleryWithPhotos struct {
	holdingGallery
	photos []site.Photo
}

// publishedPhotos lists every website album and every share-link gallery
// built on this installation, with its photos.
func publishedPhotos(chStore *channels.Store) ([]galleryWithPhotos, error) {
	chs, err := chStore.List()
	if err != nil {
		return nil, err
	}
	var out []galleryWithPhotos
	for _, ch := range chs {
		add := func(postID, title string, photos []site.Photo) {
			out = append(out, galleryWithPhotos{holdingGallery{ChannelSlug: ch.Slug, ChannelHandler: ch.Handler, PostID: postID, Title: title}, photos})
		}
		switch {
		case ch.SiteExport:
			albums, err := site.NewStore(chStore, ch.Slug).List()
			if err != nil {
				return nil, err
			}
			for _, a := range albums {
				add(a.PostID, a.Title, a.Photos)
			}
		case ch.GalleryExport:
			dir := chStore.OutputDir(ch.Slug)
			entries, err := os.ReadDir(dir)
			if err != nil && !os.IsNotExist(err) {
				return nil, err
			}
			for _, e := range entries {
				if gs, err := site.LoadGalleryState(filepath.Join(dir, e.Name(), "gallery.json")); e.IsDir() && err == nil && gs != nil {
					add(e.Name(), gs.Title, gs.Photos) // its folder is its ID
				}
			}
		}
	}
	return out, nil
}
