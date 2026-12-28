package library

import (
	"os"
	"path/filepath"
)

// LeavingWith says which of the photo IDs in among would have no file left
// once absPaths — files, or folders with everything below them — are deleted.
// A photo with a copy elsewhere in a library stays. An ID from before a file
// was changed in place counts as the photo it is now.
func (m *Manager) LeavingWith(absPaths []string, among map[string]bool) map[string]bool {
	libs, err := m.ListLibraries()
	if err != nil {
		return nil
	}
	going := make(map[string]bool, len(absPaths))
	for _, p := range absPaths {
		going[p] = true
	}
	var stores []*Store
	named := map[string][]string{} // a photo that goes, and what among calls it
	for _, l := range libs {
		store, err := m.OpenReader(l.ID)
		if err != nil {
			continue
		}
		stores = append(stores, store)
		for _, p := range absPaths {
			if !covers(l.SourcePath, p) && !covers(p, l.SourcePath) {
				continue
			}
			for _, id := range store.photoIDsAt(p) {
				for _, name := range append(store.formerIDs(id), id) {
					if among[name] {
						named[id] = append(named[id], name)
					}
				}
			}
		}
	}
	leaving := map[string]bool{}
	for id, names := range named {
		if !staysSomewhere(stores, id, going) {
			for _, n := range names {
				leaving[n] = true
			}
		}
	}
	return leaving
}

func staysSomewhere(stores []*Store, id string, going map[string]bool) bool {
	for _, s := range stores {
		for _, p := range s.strings(`SELECT abs_path FROM path_cache WHERE photo_id = ?`, id) {
			if goesWith(p, going) {
				continue
			}
			if _, err := os.Stat(p); err == nil {
				return true
			}
		}
	}
	return false
}

// goesWith says path, or a folder it lies in, is among those going.
func goesWith(path string, going map[string]bool) bool {
	for {
		if going[path] {
			return true
		}
		parent := filepath.Dir(path)
		if parent == path {
			return false
		}
		path = parent
	}
}

// photoIDsAt lists the photos known at absPath, a file, or below it, a
// folder. The range is what lies below: "0" is the character after "/".
func (s *Store) photoIDsAt(absPath string) []string {
	return s.strings(`SELECT photo_id FROM path_cache WHERE abs_path = ?
		UNION SELECT photo_id FROM path_cache WHERE abs_path > ? AND abs_path < ?`,
		absPath, absPath+"/", absPath+"0")
}

// formerIDs are the IDs the photo had before its file was changed in place.
func (s *Store) formerIDs(id string) []string {
	return s.strings(`SELECT old_id FROM photo_replaced WHERE new_id = ?`, id)
}

// strings reads a query of one text column; nothing when it cannot be read.
func (s *Store) strings(query string, args ...any) []string {
	rows, err := s.db.Query(query, args...)
	if err != nil {
		return nil
	}
	var out []string
	scanRows(rows, func() error { //nolint:errcheck
		var v string
		if err := rows.Scan(&v); err != nil {
			return err
		}
		out = append(out, v)
		return nil
	})
	return out
}
