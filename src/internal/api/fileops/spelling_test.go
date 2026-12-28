package fileops

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"huepattl.de/unterlumen/internal/media"
)

// Photos go into a folder that the disk lists by the other spelling of its ö.
// Where a disk tells the two apart, as Linux does, this is what the share did.
func TestAMoveFindsAFolderByTheOtherSpelling(t *testing.T) {
	root := resolvedTempDir(t)
	folder := filepath.Join(root, "No\u0308bel")
	if err := os.Mkdir(folder, 0o755); err != nil {
		t.Fatal(err)
	}
	for i, name := range []string{"a.jpg", "b.jpg"} {
		writeTestJPEG(t, filepath.Join(root, name), byte(i))
	}
	mux := http.NewServeMux()
	Handle(mux, root, media.NewScanCache(), nil)
	body := `{"files":["a.jpg","b.jpg"],"destination":"N` + "\u00f6" + `bel"}`
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/move", strings.NewReader(body)))
	if rec.Code != http.StatusOK || strings.Contains(rec.Body.String(), `"success":false`) {
		t.Fatalf("%d: %s", rec.Code, rec.Body)
	}
	if entries, _ := os.ReadDir(folder); len(entries) != 2 {
		t.Errorf("%d files arrived, want 2", len(entries))
	}
}
