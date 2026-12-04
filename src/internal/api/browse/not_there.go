package browse

import (
	"errors"
	"fmt"
	"io/fs"
	"net/http"
	"os"

	"huepattl.de/unterlumen/internal/pathguard"
)

// refusePath answers a path SafePath refused. A folder or file inside the
// served folder that is simply not there — a NAS share not mounted, a disk
// not connected — is said as such, with where it was looked for: answered
// "invalid path", it read like a fault of the app every time the share was
// not mounted. Anything else is an invalid path, as before.
func refusePath(w http.ResponseWriter, root, relPath string) {
	if abs, ok := pathguard.SafePathLogical(root, relPath); ok {
		if _, err := os.Stat(abs); errors.Is(err, fs.ErrNotExist) {
			http.Error(w, fmt.Sprintf("%s is not there; if it is on a network share or a disk, connect it and try again", abs), http.StatusNotFound)
			return
		}
	}
	http.Error(w, "Invalid path", http.StatusBadRequest)
}
