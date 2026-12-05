package site

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// A slug or postID from the shared register or a sidecar becomes a folder
// under albums/, which a rebuild may remove: one that would leave it is
// never used.
func TestAlbumFolderNameNeverLeavesTheAlbumsFolder(t *testing.T) {
	for _, a := range []Album{
		{Slug: "../../.."}, {Slug: "a/b"}, {Slug: `a\b`}, {Slug: ".hidden"}, {Slug: ".."},
		{PostID: "../x"}, {PostID: ""}, {Slug: "ok\x00"},
	} {
		if got := AlbumFolderName(a); got != invalidAlbumFolder {
			t.Errorf("%+v: folder %q, want %q", a, got, invalidAlbumFolder)
		}
	}
	for _, a := range []Album{{Slug: "rome-and-the-vatican"}, {Slug: "Alte Fotos (2009)"}, {PostID: "0123456789abcdef01234567"}} {
		if got := AlbumFolderName(a); got == invalidAlbumFolder {
			t.Errorf("%+v refused", a)
		}
	}
}

func TestSitemapEscapesTheAddress(t *testing.T) {
	dir := t.TempDir()
	if err := GenerateSitemap(dir, []Album{{Slug: "rome"}}, "https://example.org/?a=1&b=2"); err != nil {
		t.Fatal(err)
	}
	data, _ := os.ReadFile(filepath.Join(dir, "sitemap.xml"))
	if strings.Contains(string(data), "&b") || !strings.Contains(string(data), "&amp;b=2") {
		t.Errorf("sitemap not escaped:\n%s", data)
	}
}
