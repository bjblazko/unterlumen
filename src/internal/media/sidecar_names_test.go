package media

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func putSidecarTestFile(t *testing.T, path, text string) {
	t.Helper()
	if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
		t.Fatal(err)
	}
}

// The HEIF and the JPEG of one shot share DSCF1.xmp; moving one takes a
// copy, the other keeps its sidecar.
func TestASharedSidecarStaysWithThePhotoLeftBehind(t *testing.T) {
	src, dst := t.TempDir(), t.TempDir()
	putSidecarTestFile(t, filepath.Join(src, "DSCF1.JPG"), "jpeg")
	putSidecarTestFile(t, filepath.Join(src, "DSCF1.HIF"), "heif")
	putSidecarTestFile(t, filepath.Join(src, "DSCF1.xmp"), "names")
	if err := os.Rename(filepath.Join(src, "DSCF1.JPG"), filepath.Join(dst, "DSCF1.JPG")); err != nil {
		t.Fatal(err)
	}
	if err := CarrySidecar(os.Rename, filepath.Join(src, "DSCF1.JPG"), filepath.Join(dst, "DSCF1.JPG")); err != nil {
		t.Fatal(err)
	}
	for _, p := range []string{filepath.Join(src, "DSCF1.xmp"), filepath.Join(dst, "DSCF1.xmp")} {
		if b, err := os.ReadFile(p); err != nil || string(b) != "names" {
			t.Errorf("%s: %q, %v", p, b, err)
		}
	}
}

// Another photo's sidecar at the destination is never written over.
func TestCarrySidecarNeverOverwritesAnotherPhotos(t *testing.T) {
	dir := t.TempDir()
	putSidecarTestFile(t, filepath.Join(dir, "A.jpg"), "a")
	putSidecarTestFile(t, filepath.Join(dir, "A.xmp"), "a's names")
	putSidecarTestFile(t, filepath.Join(dir, "B.heic"), "b")
	putSidecarTestFile(t, filepath.Join(dir, "B.xmp"), "b's names")
	if !SidecarTaken(filepath.Join(dir, "A.jpg"), filepath.Join(dir, "B.jpg")) {
		t.Error("B.xmp is not reported as taken")
	}
	err := CarrySidecar(os.Rename, filepath.Join(dir, "A.jpg"), filepath.Join(dir, "B.jpg"))
	if !errors.Is(err, ErrSidecarTaken) {
		t.Errorf("err %v, want ErrSidecarTaken", err)
	}
	if b, _ := os.ReadFile(filepath.Join(dir, "B.xmp")); string(b) != "b's names" {
		t.Errorf("B.xmp now %q", b)
	}
}
