package media

import (
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
)

// A sidecar is named after its photo without the extension, so two photos
// of one name and two extensions in one folder — the HEIF and the JPEG a
// Fujifilm writes side by side — share one. These rules keep a move, a copy
// or a rename from taking that sidecar from the other photo, and from
// writing over a sidecar that belongs to a photo already at the destination.

// ErrSidecarTaken means the destination already has a sidecar of that name,
// another photo's: carrying this one there would overwrite it.
var ErrSidecarTaken = errors.New("a sidecar of the same name is already there, another photo's")

// SidecarTaken says carrying srcPhoto's sidecar to dstPhoto would overwrite
// another sidecar. A sidecar that is the source's own (a rename that only
// changes letter case) is not taken.
func SidecarTaken(srcPhoto, dstPhoto string) bool {
	src, dst := SidecarPath(srcPhoto), SidecarPath(dstPhoto)
	dstInfo, err := os.Stat(dst)
	if err != nil {
		return false
	}
	srcInfo, err := os.Stat(src)
	return err != nil || !os.SameFile(srcInfo, dstInfo)
}

// SharesSidecar says another photo or video in photo's folder has the same
// name before its extension, and so the same sidecar.
func SharesSidecar(photo string) bool {
	stem := strings.ToLower(stemOf(photo))
	entries, err := os.ReadDir(filepath.Dir(photo))
	if err != nil {
		return false
	}
	self := strings.ToLower(filepath.Base(photo))
	for _, e := range entries {
		name := e.Name()
		if e.IsDir() || strings.ToLower(name) == self || strings.ToLower(stemOf(name)) != stem {
			continue
		}
		if IsSupportedImage(name) || IsVideo(name) {
			return true
		}
	}
	return false
}

func stemOf(path string) string {
	base := filepath.Base(path)
	return strings.TrimSuffix(base, filepath.Ext(base))
}

// copyNew copies src to dst, which must not exist yet.
func copyNew(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.OpenFile(dst, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		os.Remove(dst) //nolint:errcheck
		return err
	}
	return out.Close()
}
