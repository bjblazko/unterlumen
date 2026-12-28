package publish

import (
	"bytes"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"huepattl.de/unterlumen/internal/channels"
	lib "huepattl.de/unterlumen/internal/library"
	"huepattl.de/unterlumen/internal/site"
)

// takenOut is what taking photos out of a gallery or album did.
type takenOut struct {
	removed            []site.Photo
	left               int
	remoteFolder       string // its folder below the destination's remote root
	sidecarsNotCleared int
}

// takeOutOfAlbum takes the named photos out of one album of a website: out of
// the register, their records, the album's folder, its page and download. An
// album left without photos goes from the website.
func takeOutOfAlbum(chStore *channels.Store, mgr *lib.Manager, ch *channels.Channel, postID string, files []string) (takenOut, int, error) {
	sites := site.NewStore(chStore, ch.Slug)
	albums, err := sites.List()
	if err != nil {
		return takenOut{}, http.StatusInternalServerError, errors.New("read site state: " + err.Error())
	}
	idx := indexOfAlbum(albums, postID)
	if idx == -1 {
		return takenOut{}, http.StatusNotFound, errors.New("gallery not found")
	}
	album := albums[idx]
	kept, removed, err := splitPhotos(album.Photos, files)
	if err != nil {
		return takenOut{}, http.StatusBadRequest, err
	}
	folder := site.AlbumFolderName(album)
	out := takenOut{removed: removed, left: len(kept), remoteFolder: "albums/" + folder}
	if len(kept) == 0 {
		gone, status, err := removeSiteAlbum(chStore, mgr, ch, postID)
		if err == nil {
			err = gone.regenErr
			status = http.StatusInternalServerError
		}
		out.sidecarsNotCleared = gone.sidecarsNotCleared
		return out, status, err
	}
	album.Photos, album.PhotoCount = kept, len(kept)
	album.GeneratedAt = time.Now().UTC() // changed here; online only after the upload
	if err := sites.Upsert(album); err != nil {
		return takenOut{}, http.StatusInternalServerError, errors.New("save site state: " + err.Error())
	}
	out.sidecarsNotCleared = forgetAlbumInPhotos(mgr, ch.Slug, postID, removed)
	dir := filepath.Join(chStore.OutputDir(ch.Slug), "site", "albums", folder)
	replaceCover(dir, kept, removed)
	deletePhotoFiles(dir, removed)
	if _, _, err := rebuildSiteChannel(chStore, mgr, ch); err != nil {
		return takenOut{}, http.StatusInternalServerError, err
	}
	return out, 0, nil
}

// replaceCover gives the album another cover when a photo taken out was it:
// the cover is a copy of a thumbnail, and would keep showing the photo.
func replaceCover(dir string, kept, removed []site.Photo) {
	path := filepath.Join(dir, "cover.jpg")
	cover, err := os.ReadFile(path)
	if err != nil {
		return
	}
	for _, p := range removed {
		thumb, err := os.ReadFile(filepath.Join(dir, p.ThumbFilename))
		if err != nil || !bytes.Equal(thumb, cover) {
			continue
		}
		if next, err := os.ReadFile(filepath.Join(dir, site.CoverThumb(site.BuildGalleryItems(kept)))); err == nil {
			os.WriteFile(path, next, 0o644) //nolint:errcheck
		}
		return
	}
}
