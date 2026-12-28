package library

import (
	"path/filepath"
	"testing"
)

// Only a photo whose last file goes leaves: one with a copy elsewhere stays,
// and a folder takes everything below it.
func TestLeavingWithCountsOnlyLastCopies(t *testing.T) {
	src := t.TempDir()
	mgr, err := NewManager(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	l, _ := mgr.CreateLibrary("One", "", src)
	single := filepath.Join(src, "a", "single.jpg")
	twin, copied := filepath.Join(src, "a", "twin.jpg"), filepath.Join(src, "ab", "twin.jpg")
	writePhoto(t, single, "single", day)
	writePhoto(t, twin, "twin", day)
	writePhoto(t, copied, "twin", day)
	mgr.IndexFilesSync(l.ID, []string{single, twin, copied})
	s, _ := mgr.OpenStore(l.ID)
	singleID, _, _, _, _ := s.GetPathCache(single)
	twinID, _, _, _, _ := s.GetPathCache(twin)
	if err := s.recordReplaced("before-crop", singleID); err != nil {
		t.Fatal(err)
	}
	among := map[string]bool{singleID: true, twinID: true, "before-crop": true, "never": true}

	cases := map[string]struct {
		paths []string
		want  []string
	}{
		"a file":                    {[]string{single}, []string{singleID, "before-crop"}},
		"one of two copies":         {[]string{twin}, nil},
		"both copies":               {[]string{twin, copied}, []string{twinID}},
		"a folder, not its sibling": {[]string{filepath.Join(src, "a")}, []string{singleID, "before-crop"}},
		"everything":                {[]string{src}, []string{singleID, "before-crop", twinID}},
	}
	for name, c := range cases {
		got := mgr.LeavingWith(c.paths, among)
		if len(got) != len(c.want) {
			t.Errorf("%s: %v, want %v", name, got, c.want)
		}
		for _, id := range c.want {
			if !got[id] {
				t.Errorf("%s: %s is missing", name, id)
			}
		}
	}
}
