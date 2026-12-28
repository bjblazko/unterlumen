package pathguard

import (
	"os"
	"path/filepath"
	"testing"
)

// One name in the two spellings of its ö: one letter, and o with a mark.
const oneLetter, withMark = "N\u00f6bel", "No\u0308bel"

// A folder made in the app was listed by the share with its ö spelled the
// other way; the first photo moved there arrived and nineteen did not.
func TestAPathComesOutAsTheDiskSpellsIt(t *testing.T) {
	root, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	folder := filepath.Join(root, "2026", withMark)
	if err := os.MkdirAll(folder, 0o755); err != nil {
		t.Fatal(err)
	}
	rel := filepath.Join("2026", oneLetter)
	cases := map[string]struct{ root, rel, want string }{
		"folder":          {root, rel, folder},
		"new file in it":  {root, filepath.Join(rel, "a.heic"), filepath.Join(folder, "a.heic")},
		"no photo folder": {"/", filepath.Join(root, rel)[1:], folder},
		"not there yet":   {root, "2026/Köln", filepath.Join(root, "2026/Köln")},
	}
	for name, c := range cases {
		if got, ok := SafePath(c.root, c.rel); !ok || got != c.want {
			t.Errorf("%s: %+q, %v; want %+q", name, got, ok, c.want)
		}
	}
	if got, ok := Inside("/", filepath.Join(root, rel)); !ok || got != folder {
		t.Errorf("Inside: %+q, %v; want %+q", got, ok, folder)
	}
	if got, ok := SafePath(filepath.Join(root, "2026"), "../../"+oneLetter); ok {
		t.Errorf("a path out of the root came through as %q", got)
	}
}
