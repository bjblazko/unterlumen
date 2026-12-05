package batchrename

import (
	"os"
	"path/filepath"
	"testing"
)

func newNames(ms []batchRenameMapping) []string {
	var out []string
	for _, m := range ms {
		out = append(out, m.NewName)
	}
	return out
}

// "A.jpg" and "a.jpg" are one file on macOS; "X.jpg" and "X.heic" share
// one sidecar. Both pairs are conflicts — unless the photos already shared
// their name, one shot in two formats.
func TestConflictsIgnoreCaseAndExtension(t *testing.T) {
	ms := []batchRenameMapping{
		{File: "a/1.jpg", NewName: "Trip.jpg"},
		{File: "a/2.jpg", NewName: "trip.jpg"},
		{File: "b/3.jpg", NewName: "X.jpg"},
		{File: "b/4.heic", NewName: "X.heic"},
		{File: "c/DSCF1.JPG", NewName: "Shot.jpg"},
		{File: "c/DSCF1.HIF", NewName: "Shot.hif"},
	}
	applyConflictSuffixes(ms)
	got := newNames(ms)
	want := []string{"Trip_001.jpg", "trip_002.jpg", "X_001.jpg", "X_002.heic", "Shot.jpg", "Shot.hif"}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("%s → %s, want %s", ms[i].File, got[i], want[i])
		}
	}
}

// A new name whose sidecar is another photo's is refused before anything
// is renamed.
func TestARenameRefusesAnotherPhotosSidecar(t *testing.T) {
	root := t.TempDir()
	for name, text := range map[string]string{"A.jpg": "a", "A.xmp": "a names", "B.heic": "b", "B.xmp": "b names"} {
		os.WriteFile(filepath.Join(root, name), []byte(text), 0o644) //nolint:errcheck
	}
	if _, refused := checkExternalCollisions(root, []batchRenameMapping{{File: "A.jpg", NewName: "B.jpg"}}); !refused {
		t.Error("A.jpg → B.jpg would overwrite B.heic's sidecar, but was allowed")
	}
	if _, refused := checkExternalCollisions(root, []batchRenameMapping{{File: "A.jpg", NewName: "C.jpg"}}); refused {
		t.Error("a free name was refused")
	}
}
