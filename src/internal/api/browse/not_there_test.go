package browse

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// A folder of a NAS share that is not mounted is not there; the answer says
// so, with the folder, instead of "invalid path". A way out of the served
// folder stays an invalid path.
func TestAFolderThatIsNotThereIsSaidSo(t *testing.T) {
	root := t.TempDir()
	os.MkdirAll(filepath.Join(root, "Volumes", "temp"), 0o755) //nolint:errcheck
	h := handleBrowseDirs(root)

	for _, tc := range []struct {
		path   string
		status int
		says   string
	}{
		{"Volumes/nas/Timo/Bilder/Fotos/Chronologisch", http.StatusNotFound, "Chronologisch is not there; if it is on a network share or a disk, connect it"},
		{"../outside", http.StatusBadRequest, "Invalid path"},
		{"Volumes/temp", http.StatusOK, ""},
	} {
		rec := httptest.NewRecorder()
		h(rec, httptest.NewRequest(http.MethodGet, "/api/browse/dirs?path="+tc.path, nil))
		if rec.Code != tc.status || !strings.Contains(rec.Body.String(), tc.says) {
			t.Errorf("%s: %d %q, want %d containing %q", tc.path, rec.Code, rec.Body.String(), tc.status, tc.says)
		}
	}
}
