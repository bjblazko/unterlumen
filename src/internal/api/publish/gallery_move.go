package publish

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"huepattl.de/unterlumen/internal/channels"
	"huepattl.de/unterlumen/internal/deploy"
	lib "huepattl.de/unterlumen/internal/library"
	"huepattl.de/unterlumen/internal/media"
	"huepattl.de/unterlumen/internal/pathguard"
	"huepattl.de/unterlumen/internal/site"
)

// Moving a share-link gallery to another destination that uploads to the
// same place, so its address — the host's root plus the gallery's postID —
// stays what was shared (feature doc 2026-09-23-move-gallery-to). Nothing is
// uploaded or deleted remotely: the files are already where they belong.

// moveTarget is one destination a gallery could move to, and why not.
type moveTarget struct {
	Slug   string `json:"slug"`
	Name   string `json:"name"`
	Reason string `json:"reason,omitempty"` // empty: the gallery can move there
}

// movePlan is what a move would do, read before anything is written.
type movePlan struct {
	Photos  int          `json:"photos"`
	Drafts  int          `json:"drafts"`
	Targets []moveTarget `json:"targets"`
}

func registerMoveRoutes(mux *http.ServeMux, mgr *lib.Manager, chStore *channels.Store, draftStore *channels.DraftStore) {
	mux.HandleFunc("GET /api/channels/{slug}/galleries/{postID}/move", planGalleryMove(chStore, draftStore))
	mux.HandleFunc("POST /api/channels/{slug}/galleries/{postID}/move", trackDestination(mgr, chStore, "Moving a gallery of", moveGallery(mgr, chStore, draftStore)))
}

func planGalleryMove(chStore *channels.Store, draftStore *channels.DraftStore) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		from, gs, status, err := shareLinkGallery(chStore, r.PathValue("slug"), r.PathValue("postID"))
		if err != nil {
			http.Error(w, err.Error(), status)
			return
		}
		all, err := chStore.List()
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		plan := movePlan{Photos: len(gs.Photos), Drafts: len(albumDrafts(draftStore, from.Slug, gs.PostID)), Targets: []moveTarget{}}
		for _, to := range all {
			if to.Slug == from.Slug {
				continue
			}
			plan.Targets = append(plan.Targets, moveTarget{Slug: to.Slug, Name: to.Name, Reason: moveBlocker(chStore, from, to, gs.PostID)})
		}
		writeJSON(w, plan)
	}
}

func moveGallery(mgr *lib.Manager, chStore *channels.Store, draftStore *channels.DraftStore) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			To string `json:"to"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.To == "" {
			http.Error(w, "the destination to move to is missing", http.StatusBadRequest)
			return
		}
		from, gs, status, err := shareLinkGallery(chStore, r.PathValue("slug"), r.PathValue("postID"))
		if err != nil {
			http.Error(w, err.Error(), status)
			return
		}
		to, err := chStore.Get(body.To)
		if err != nil {
			http.Error(w, "destination not found: "+body.To, http.StatusNotFound)
			return
		}
		if reason := moveBlocker(chStore, from, to, gs.PostID); reason != "" {
			http.Error(w, "the gallery cannot move to "+to.Name+": "+reason, http.StatusConflict)
			return
		}
		notReached, err := relocateGallery(mgr, chStore, draftStore, from.Slug, to.Slug, gs)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		writeJSON(w, map[string]any{
			"moved":            true,
			"photosNotReached": notReached,
			"sourceEmpty":      !hasGalleries(chStore, draftStore, from.Slug),
		})
	}
}

// shareLinkGallery reads a gallery of a share-link destination that has been
// built here: one that can be moved, or have photos taken out.
func shareLinkGallery(chStore *channels.Store, slug, postID string) (*channels.Channel, *site.GalleryState, int, error) {
	if chStore == nil {
		return nil, nil, http.StatusServiceUnavailable, errors.New("channel store not available")
	}
	ch, err := chStore.Get(slug)
	if err != nil {
		return nil, nil, http.StatusNotFound, errors.New("destination not found: " + slug)
	}
	if !ch.GalleryExport || ch.SiteExport {
		return nil, nil, http.StatusBadRequest, errors.New("only a gallery of a share-link destination can do this; a website album lives in its website")
	}
	dir, ok := pathguard.SafePath(chStore.OutputDir(slug), postID)
	if !ok || postID == "" {
		return nil, nil, http.StatusBadRequest, errors.New("invalid gallery id")
	}
	gs, err := site.LoadGalleryState(filepath.Join(dir, "gallery.json"))
	if err != nil || gs == nil {
		return nil, nil, http.StatusNotFound, errors.New("gallery not found")
	}
	// The folders a move touches are named by the checked ID in the
	// address; the postID written in gallery.json is not trusted for paths.
	gs.PostID = postID
	return ch, gs, 0, nil
}

// moveBlocker says why a gallery of from cannot move to to, or "" when it
// can: anything that would change the gallery's address, or a gallery
// already there under the same postID.
func moveBlocker(chStore *channels.Store, from, to *channels.Channel, postID string) string {
	switch {
	case to.SiteExport:
		return "it is a website, whose albums have addresses of their own"
	case !to.GalleryExport:
		return "it makes files, not galleries"
	case to.Handler != from.Handler:
		return "it uploads in another way"
	case from.Handler == "rsync" && !sameUploadFolder(from, to):
		return "it uploads to another host or folder"
	case galleryBase(from) != galleryBase(to):
		return "its galleries have another address"
	}
	if _, err := os.Stat(filepath.Join(chStore.OutputDir(to.Slug), postID)); err == nil {
		return "it already has a gallery with this address"
	}
	return ""
}

func sameUploadFolder(a, b *channels.Channel) bool {
	ta, errA := deploy.TargetFromConfig(a.HandlerConfig)
	tb, errB := deploy.TargetFromConfig(b.HandlerConfig)
	if errA != nil || errB != nil {
		return false
	}
	return strings.EqualFold(ta.Host, tb.Host) && ta.Port == tb.Port &&
		strings.TrimRight(ta.RemotePath, "/") == strings.TrimRight(tb.RemotePath, "/")
}

// galleryBase is where a destination's galleries are found online, or "".
func galleryBase(ch *channels.Channel) string {
	base, _ := resolveGalleryURL(ch, galleryListItem{})
	return base
}

// relocateGallery moves the gallery in the order that is safe to stop at
// any point — its address answers throughout: the folder first (with its
// gallery.json), then the photos' sidecars and keys, then its drafts. It
// returns how many photos it could not reach from here.
func relocateGallery(mgr *lib.Manager, chStore *channels.Store, draftStore *channels.DraftStore, from, to string, gs *site.GalleryState) (int, error) {
	src := filepath.Join(chStore.OutputDir(from), gs.PostID)
	dst := filepath.Join(chStore.OutputDir(to), gs.PostID)
	if err := moveDir(src, dst); err != nil {
		return 0, fmt.Errorf("move the gallery's folder: %w", err)
	}
	notReached := movePublicationsInPhotos(mgr, from, to, gs.PostID, gs.Photos)
	if err := moveAlbumDrafts(mgr, draftStore, from, to, gs.PostID); err != nil {
		return notReached, fmt.Errorf("the gallery moved, but its waiting photos did not: %w", err)
	}
	return notReached, nil
}

// moveDir renames src to dst, or copies and then removes it where the two
// output folders lie on different disks.
func moveDir(src, dst string) error {
	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		return err
	}
	if err := os.Rename(src, dst); err == nil {
		return nil
	}
	if err := copyTree(src, dst); err != nil {
		os.RemoveAll(dst) //nolint:errcheck
		return err
	}
	return os.RemoveAll(src)
}

func copyTree(src, dst string) error {
	return filepath.WalkDir(src, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		rel, _ := filepath.Rel(src, path)
		target := filepath.Join(dst, rel)
		if d.IsDir() {
			return os.MkdirAll(target, 0o755)
		}
		return copyFile(path, target)
	})
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		return err
	}
	return out.Close()
}

// movePublicationsInPhotos rewrites the album's record in each photo's
// sidecar to the new destination, then makes every library's keys of the
// photo what the sidecar says. Photos no library here holds, or whose file
// is out of reach, are counted.
func movePublicationsInPhotos(mgr *lib.Manager, from, to, postID string, photos []site.Photo) (notReached int) {
	reached := map[string]bool{}
	var ids []string
	for _, p := range photos {
		if p.PhotoID == "" {
			notReached++
		} else {
			ids = append(ids, p.PhotoID)
		}
	}
	if mgr != nil {
		libs, _ := mgr.ListLibraries()
		for _, l := range libs {
			store, err := mgr.OpenStore(l.ID)
			if err != nil {
				continue
			}
			for _, id := range ids {
				if movePublicationOfPhoto(store, id, from, to, postID, !reached[id]) {
					reached[id] = true
				}
			}
			store.Close()
		}
	}
	for _, id := range ids {
		if !reached[id] {
			notReached++
		}
	}
	return notReached
}

// movePublicationOfPhoto moves one photo's record in one library; the
// sidecar, one file for every library, only when writeSidecar.
func movePublicationOfPhoto(store *lib.Store, id, from, to, postID string, writeSidecar bool) bool {
	hint, err := store.GetPhotoPathHint(id)
	if err != nil || hint == "" {
		return false
	}
	if _, err := os.Stat(hint); err != nil {
		return false
	}
	if writeSidecar && media.MovePublication(hint, from, to, postID) != nil {
		return false
	}
	deleteAlbumKeys(store, id, from, postID) // also the legacy published: keys
	store.ApplySidecarPublications(id, hint) //nolint:errcheck
	return true
}

// albumDrafts are the drafts of a destination waiting to go into the album.
func albumDrafts(draftStore *channels.DraftStore, slug, postID string) []*channels.Draft {
	var out []*channels.Draft
	for _, d := range channelDrafts(draftStore, slug) {
		if d.Target.PostID == postID {
			out = append(out, d)
		}
	}
	return out
}

// moveAlbumDrafts moves the album's drafts, keeping their target, and the
// pending markers of their photos with them.
func moveAlbumDrafts(mgr *lib.Manager, draftStore *channels.DraftStore, from, to, postID string) error {
	for _, d := range albumDrafts(draftStore, from, postID) {
		if err := draftStore.MoveDraft(from, to, d.ID); err != nil {
			return err
		}
		movePendingMarkers(mgr, d, from, to)
	}
	return nil
}

func movePendingMarkers(mgr *lib.Manager, d *channels.Draft, from, to string) {
	if mgr == nil {
		return
	}
	for _, p := range d.Photos {
		store, err := mgr.OpenStore(p.LibraryID)
		if err != nil {
			continue
		}
		title := metaValue(store, p.PhotoID, PendingPrefix+from+":"+d.ID)
		store.UpsertMeta(p.PhotoID, PendingPrefix+to, d.ID)           //nolint:errcheck
		store.UpsertMeta(p.PhotoID, PendingPrefix+to+":"+d.ID, title) //nolint:errcheck
		clearPendingMarkers(store, p.PhotoID, from, d.ID)
		store.Close()
	}
}

// hasGalleries says whether a destination still has a gallery or a draft.
func hasGalleries(chStore *channels.Store, draftStore *channels.DraftStore, slug string) bool {
	if len(channelDrafts(draftStore, slug)) > 0 {
		return true
	}
	entries, err := os.ReadDir(chStore.OutputDir(slug))
	if err != nil {
		return false
	}
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}
		if _, err := os.Stat(filepath.Join(chStore.OutputDir(slug), e.Name(), "gallery.json")); err == nil {
			return true
		}
	}
	return false
}
