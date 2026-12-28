package library

import (
	"path/filepath"

	unicodenorm "golang.org/x/text/unicode/norm"

	"huepattl.de/unterlumen/internal/spelling"
)

// The index knows a file by the spelling the disk lists (package spelling).

// respell brings the photos known by another spelling of a path that a walk
// just found, listed in files, to the walk's. Nothing is read again, and what
// is known of the photos stays.
func (idx *Indexer) respell(files []string) {
	listed := map[string]string{} // each path a walk found, by its spelling in one code point
	exact := fileSet(files)
	for _, f := range files {
		if !spelling.IsASCII(f) {
			listed[unicodenorm.NFC.String(f)] = f
		}
	}
	if len(listed) == 0 {
		return
	}
	known, err := idx.store.pathsBeyondASCII()
	if err != nil {
		return
	}
	for _, p := range known {
		to := listed[unicodenorm.NFC.String(p)]
		// Asked last, since it reads folders: where a disk tells the two
		// spellings apart, both may be there.
		if exact[p] || to == "" || idx.speller.AsListed(p) != to {
			continue
		}
		if idx.store.respellPath(p, to) == nil {
			idx.changed = true
		}
	}
}

// pathsBeyondASCII are the known paths with a character that may have two
// spellings.
func (s *Store) pathsBeyondASCII() ([]string, error) {
	rows, err := s.db.Query(`SELECT abs_path FROM path_cache WHERE abs_path GLOB '*[^ -~]*'
		UNION SELECT path_hint FROM photos WHERE path_hint GLOB '*[^ -~]*'`)
	if err != nil {
		return nil, err
	}
	var paths []string
	err = scanRows(rows, func() error {
		var p string
		if err := rows.Scan(&p); err != nil {
			return err
		}
		paths = append(paths, p)
		return nil
	})
	return paths, err
}

// respellPath knows the file at from as to, its other spelling.
func (s *Store) respellPath(from, to string) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback() //nolint:errcheck
	for _, q := range []struct {
		sql  string
		args []any
	}{
		{`UPDATE path_cache SET abs_path = ? WHERE abs_path = ? AND NOT EXISTS (SELECT 1 FROM path_cache WHERE abs_path = ?)`, []any{to, from, to}},
		{`DELETE FROM path_cache WHERE abs_path = ?`, []any{from}},
		{`UPDATE photos SET path_hint = ?, filename = ? WHERE path_hint = ?`, []any{to, filepath.Base(to), from}},
	} {
		if _, err := tx.Exec(q.sql, q.args...); err != nil {
			return err
		}
	}
	return tx.Commit()
}
