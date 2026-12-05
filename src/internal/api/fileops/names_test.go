package fileops

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

// A folder moved or copied into itself was copied into itself again and
// again until the path grew too long.
func TestAFolderCannotGoIntoItself(t *testing.T) {
	root := t.TempDir()
	trip := filepath.Join(root, "Trip")
	os.MkdirAll(filepath.Join(trip, "Day 1"), 0o755) //nolint:errcheck
	done := applyFileOp(root, []string{"Trip"}, filepath.Join(trip, "Day 1"), moveFile)
	if len(done.results) != 1 || done.results[0].Success {
		t.Fatalf("results %+v, want refused", done.results)
	}
	if _, err := os.Stat(filepath.Join(trip, "Day 1", "Trip")); !os.IsNotExist(err) {
		t.Error("something was copied into the folder")
	}
	// A sibling whose name starts with two dots is not inside.
	os.MkdirAll(filepath.Join(root, "..more"), 0o755) //nolint:errcheck
	if err := checkDestination(trip, filepath.Join(root, "..more", "Trip")); err != nil {
		t.Errorf("sibling refused: %v", err)
	}
}

// A photo whose sidecar would land on another photo's stays where it is.
func TestAMoveRefusesToOverwriteAnotherSidecar(t *testing.T) {
	root := t.TempDir()
	os.MkdirAll(filepath.Join(root, "in"), 0o755)                                   //nolint:errcheck
	os.MkdirAll(filepath.Join(root, "out"), 0o755)                                  //nolint:errcheck
	os.WriteFile(filepath.Join(root, "in", "A.jpg"), []byte("a"), 0o644)            //nolint:errcheck
	os.WriteFile(filepath.Join(root, "in", "A.xmp"), []byte("a names"), 0o644)      //nolint:errcheck
	os.WriteFile(filepath.Join(root, "out", "A.heic"), []byte("other"), 0o644)      //nolint:errcheck
	os.WriteFile(filepath.Join(root, "out", "A.xmp"), []byte("other names"), 0o644) //nolint:errcheck
	done := applyFileOp(root, []string{"in/A.jpg"}, filepath.Join(root, "out"), moveFile)
	if done.results[0].Success {
		t.Fatal("moved although out/A.xmp is another photo's")
	}
	if b, _ := os.ReadFile(filepath.Join(root, "out", "A.xmp")); string(b) != "other names" {
		t.Errorf("out/A.xmp now %q", b)
	}
}

func TestACopyKeepsTheDateItWasChanged(t *testing.T) {
	dir := t.TempDir()
	src, dst := filepath.Join(dir, "a.jpg"), filepath.Join(dir, "b.jpg")
	os.WriteFile(src, []byte("photo"), 0o644) //nolint:errcheck
	old := time.Date(2009, 9, 8, 14, 41, 0, 0, time.UTC)
	os.Chtimes(src, old, old) //nolint:errcheck
	if err := copyFile(src, dst); err != nil {
		t.Fatal(err)
	}
	if info, _ := os.Stat(dst); !info.ModTime().Equal(old) {
		t.Errorf("copy dated %v, want %v", info.ModTime(), old)
	}
}
