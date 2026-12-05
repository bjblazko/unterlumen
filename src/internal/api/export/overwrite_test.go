package export

import (
	"os"
	"path/filepath"
	"testing"
)

// An export never writes over a file: not another photo's of the same name,
// not the original exported into its own folder.
func TestExportNeverOverwrites(t *testing.T) {
	dir := t.TempDir()
	os.WriteFile(filepath.Join(dir, "IMG.jpg"), []byte("the original"), 0o644) //nolint:errcheck
	names := map[string]int{}
	for _, data := range []string{"first", "second"} {
		if err := writeNewFile(dir, "IMG.jpg", []byte(data), names); err != nil {
			t.Fatal(err)
		}
	}
	read := func(n string) string { b, _ := os.ReadFile(filepath.Join(dir, n)); return string(b) }
	if read("IMG.jpg") != "the original" {
		t.Error("the original was written over")
	}
	if read("IMG (2).jpg") != "first" || read("IMG (3).jpg") != "second" {
		t.Errorf("exports %q, %q", read("IMG (2).jpg"), read("IMG (3).jpg"))
	}
}
