package library

import (
	"os"
	"path/filepath"
	"strings"

	unicodenorm "golang.org/x/text/unicode/norm"
)

// A letter like ö has two spellings in Unicode: one code point, or o and a
// mark. A Mac lists a file by one of them, on a share not always by the one
// it was created with, and opens it by the other only sometimes: a share's
// folder found so once was "not there" minutes later. The index also compares
// paths byte by byte, so a folder known by both was two folders. It knows a
// file by the spelling the disk lists, which is what a walk finds; the names
// are compared as text, never by asking the disk for the other spelling.

// speller finds how the disk lists the names below root. It remembers the
// folders it looked up and is not for concurrent use.
type speller struct {
	root    string
	folders map[string]string
}

func newSpeller(root string) *speller { return &speller{root: root, folders: map[string]string{}} }

// asListed is path as the disk lists it; path itself when it lies outside
// the root or is not there. Names in ASCII have one spelling and cost nothing.
func (sp *speller) asListed(path string) string {
	rel, ok := strings.CutPrefix(path, sp.root+string(filepath.Separator))
	if !ok || isASCII(rel) {
		return path
	}
	if known, ok := sp.folders[path]; ok {
		return known
	}
	parent := sp.root
	if dir := filepath.Dir(path); dir != sp.root {
		parent = sp.asListed(dir)
		sp.folders[dir] = parent
	}
	return filepath.Join(parent, nameAsListed(parent, filepath.Base(path)))
}

func nameAsListed(dir, name string) string {
	if isASCII(name) {
		return name
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		return name
	}
	for _, e := range entries {
		if e.Name() == name {
			return name
		}
	}
	want := unicodenorm.NFC.String(name)
	for _, e := range entries {
		if unicodenorm.NFC.String(e.Name()) == want {
			return e.Name()
		}
	}
	return name
}

func isASCII(s string) bool {
	for i := 0; i < len(s); i++ {
		if s[i] >= 0x80 {
			return false
		}
	}
	return true
}

// AsListed is path, inside the library's folder root, as the disk lists it.
func AsListed(root, path string) string { return newSpeller(root).asListed(path) }

// respell brings the photos known by another spelling of a path that a walk
// just found, listed in files, to the walk's. Nothing is read again, and what
// is known of the photos stays.
func (idx *Indexer) respell(files []string) {
	listed := map[string]string{} // each path a walk found, by its spelling in one code point
	exact := fileSet(files)
	for _, f := range files {
		if !isASCII(f) {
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
		if exact[p] || to == "" || idx.speller.asListed(p) != to {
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
