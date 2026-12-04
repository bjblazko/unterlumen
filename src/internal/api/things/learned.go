package apithings

import (
	"net/http"

	lib "huepattl.de/unterlumen/internal/library"
)

// What libraries learned from the owner's removals (ADR-0066): listed, undone
// per thing, and the photos already tagged that a review would take it from.

func registerLearned(mux *http.ServeMux, mgr *lib.Manager) {
	mux.HandleFunc("GET /api/library/things/learned", learned(mgr))
	mux.HandleFunc("DELETE /api/library/{id}/things/learned/{thing}", undoLearned(mgr))
	mux.HandleFunc("GET /api/library/{id}/things/learned/{thing}/past", pastPhotos(mgr))
}

// libraryLearned is one thing one library learned to be surer of.
type libraryLearned struct {
	Library     string `json:"library"`
	LibraryName string `json:"libraryName"`
	lib.Learned
}

func learned(mgr *lib.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		libs, err := mgr.ListLibraries()
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		out := []libraryLearned{}
		for _, l := range libs {
			store, err := mgr.OpenStore(l.ID)
			if err != nil {
				continue // an unreachable library has nothing to show now
			}
			list, err := store.LearnedThings()
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			for _, x := range list {
				out = append(out, libraryLearned{Library: l.ID, LibraryName: l.Name, Learned: x})
			}
		}
		writeJSON(w, out)
	}
}

func undoLearned(mgr *lib.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		store, err := mgr.OpenStore(r.PathValue("id"))
		if err != nil {
			http.Error(w, "The library was not found.", http.StatusNotFound)
			return
		}
		if err := store.UndoLearned(r.PathValue("thing")); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}
}

func pastPhotos(mgr *lib.Manager) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		store, err := mgr.OpenStore(r.PathValue("id"))
		if err != nil {
			http.Error(w, "The library was not found.", http.StatusNotFound)
			return
		}
		ids, err := store.PastPhotosBelow(r.PathValue("thing"))
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		writeJSON(w, ids)
	}
}
