// Package spelling finds how the disk spells a name that Unicode can write in
// two ways.
package spelling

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
// paths byte by byte, so a folder known by both was two folders. Files are
// known, opened and moved by the spelling the disk lists, which is what a walk
// finds; the names are compared as text, never by asking the disk for the
// other spelling.

// Speller finds how the disk lists the names below root. It remembers the
// folders it looked up and is not for concurrent use.
type Speller struct {
	root    string
	folders map[string]string
}

// New makes a Speller for the folder root.
func New(root string) *Speller { return &Speller{root: root, folders: map[string]string{}} }

// AsListed is path as the disk lists it; path itself when it lies outside
// the root or is not there. Names in ASCII have one spelling and cost nothing.
func (sp *Speller) AsListed(path string) string {
	rel, ok := strings.CutPrefix(path, strings.TrimSuffix(sp.root, string(filepath.Separator))+string(filepath.Separator))
	if !ok || IsASCII(rel) {
		return path
	}
	if known, ok := sp.folders[path]; ok {
		return known
	}
	parent := sp.root
	if dir := filepath.Dir(path); dir != sp.root {
		parent = sp.AsListed(dir)
		sp.folders[dir] = parent
	}
	return filepath.Join(parent, nameListed(parent, filepath.Base(path)))
}

func nameListed(dir, name string) string {
	if IsASCII(name) {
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

// IsASCII says s has only one spelling.
func IsASCII(s string) bool {
	for i := 0; i < len(s); i++ {
		if s[i] >= 0x80 {
			return false
		}
	}
	return true
}

// AsListed is path, inside the library's folder root, as the disk lists it.
func AsListed(root, path string) string { return New(root).AsListed(path) }
