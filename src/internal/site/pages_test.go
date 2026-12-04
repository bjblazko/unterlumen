package site

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"huepattl.de/unterlumen/internal/channels"
)

func readSiteFile(t *testing.T, dir, name string) string {
	t.Helper()
	b, err := os.ReadFile(filepath.Join(dir, name))
	if err != nil {
		t.Fatalf("read %s: %v", name, err)
	}
	return string(b)
}

func TestPrivacyPageWrittenAndLinked(t *testing.T) {
	dir := t.TempDir()
	ch := &channels.Channel{SiteTitle: "Fotos", SiteImprint: "Jane Doe", SitePrivacy: "## Server logs\n\nThe host keeps logs for 7 days."}
	nav := BuildNavContext(ch, dir, true)

	if err := GeneratePrivacyPage(dir, ch, nav); err != nil {
		t.Fatal(err)
	}
	if err := GenerateImprintPage(dir, ch, nav); err != nil {
		t.Fatal(err)
	}
	privacy := readSiteFile(t, dir, "privacy.html")
	for _, want := range []string{"<title>Privacy | Fotos</title>", "<h2>Server logs</h2>", `href="legal.html"`} {
		if !strings.Contains(privacy, want) {
			t.Errorf("privacy.html lacks %q", want)
		}
	}
	if strings.Contains(privacy, `href="privacy.html"`) {
		t.Error("privacy.html links itself")
	}
	if !strings.Contains(readSiteFile(t, dir, "legal.html"), `href="privacy.html"`) {
		t.Error("legal.html does not link privacy.html")
	}

	index := string(GenerateIndex(ch.SiteTitle, "", "", nil, nav))
	if strings.Count(index, `href="privacy.html"`) != 2 {
		t.Error("index.html should link privacy.html in its nav and its footer")
	}
	album := BuildNavContext(ch, dir, false)
	if !album.HasPrivacy {
		t.Error("album pages are not told about the privacy page")
	}
}

func TestEmptiedTextPageIsRemoved(t *testing.T) {
	dir := t.TempDir()
	ch := &channels.Channel{SiteTitle: "Fotos", SitePrivacy: "Text", SiteAbout: "Me"}
	nav := BuildNavContext(ch, dir, true)
	if err := GeneratePrivacyPage(dir, ch, nav); err != nil {
		t.Fatal(err)
	}
	if err := GenerateAboutPage(dir, ch, false, nav); err != nil {
		t.Fatal(err)
	}

	ch.SitePrivacy, ch.SiteAbout = "", ""
	nav = BuildNavContext(ch, dir, true)
	if err := GeneratePrivacyPage(dir, ch, nav); err != nil {
		t.Fatal(err)
	}
	if err := GenerateAboutPage(dir, ch, false, nav); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"privacy.html", "about.html"} {
		if _, err := os.Stat(filepath.Join(dir, name)); !os.IsNotExist(err) {
			t.Errorf("%s still there after its text was emptied", name)
		}
	}
	// Removing a page that was never there is not an error.
	if err := GeneratePrivacyPage(dir, ch, nav); err != nil {
		t.Errorf("second removal: %v", err)
	}
}
