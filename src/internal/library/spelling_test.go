package library

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"huepattl.de/unterlumen/internal/spelling"
)

// One name in the two spellings of its ö: one letter, and o with a mark.
const oneLetter, withMark = "N\u00f6bel", "No\u0308bel"

// twoSpellings makes the folder withMark in a new library folder and skips
// where the disk does not find it by its other spelling, as Linux does not:
// there the two are two folders.
func twoSpellings(t *testing.T) (root string) {
	t.Helper()
	root = t.TempDir()
	if err := os.Mkdir(filepath.Join(root, withMark), 0o755); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(root, oneLetter)); err != nil {
		t.Skip("this disk tells the two spellings apart")
	}
	return root
}

func countIn(t *testing.T, s *Store, folder string) int {
	t.Helper()
	res, err := s.BrowseFolder(folder)
	if err != nil {
		t.Fatal(err)
	}
	return len(res.Photos)
}

func drainRun(run func(chan<- Progress)) {
	ch := make(chan Progress, 64)
	go run(ch)
	for range ch {
	}
}

// Photos copied in by the app and videos found by a scan were in two folders
// of the same look when the disk spelled the folder's ö another way.
func TestAFileIsIndexedAsTheDiskSpellsItsFolder(t *testing.T) {
	root := twoSpellings(t)
	idx, store := newTestIndexer(t, root)
	writeIndexJPEG(t, filepath.Join(root, withMark, "a.jpg"))
	if err := idx.IndexFile(filepath.Join(root, oneLetter, "a.jpg")); err != nil {
		t.Fatal(err)
	}
	if n := countIn(t, store, filepath.Join(root, withMark)); n != 1 {
		t.Errorf("%d photos in the folder as the disk spells it, want 1", n)
	}
	if n := countIn(t, store, filepath.Join(root, oneLetter)); n != 0 {
		t.Errorf("%d photos in the folder's other spelling, want none", n)
	}
}

// What an older version left under the other spelling goes to the folder it
// is in, with any scan that sees the folder, and is not read again.
func TestAScanBringsTheSpellingsTogether(t *testing.T) {
	runs := map[string]func(*Indexer, chan<- Progress){
		"check":            func(i *Indexer, p chan<- Progress) { i.Run(context.Background(), p) },
		"scan of a folder": func(i *Indexer, p chan<- Progress) { i.RunScanNewInFolder(context.Background(), p, oneLetter) },
		"cleanup":          func(i *Indexer, p chan<- Progress) { i.RunCleanupInFolder(context.Background(), p, oneLetter) },
	}
	for name, run := range runs {
		root := twoSpellings(t)
		idx, store := newTestIndexer(t, root)
		writeIndexJPEG(t, filepath.Join(root, withMark, "a.jpg"))
		if err := idx.indexFile(filepath.Join(root, oneLetter, "a.jpg")); err != nil { // as it was before
			t.Fatal(err)
		}
		drainRun(func(p chan<- Progress) { run(idx, p) })
		if n := countIn(t, store, filepath.Join(root, withMark)); n != 1 {
			t.Errorf("%s: %d photos where the disk has the folder, want 1", name, n)
		}
		if n := countIn(t, store, filepath.Join(root, oneLetter)); n != 0 {
			t.Errorf("%s: %d photos left under the other spelling", name, n)
		}
		if _, _, _, found, _ := store.GetPathCache(filepath.Join(root, oneLetter, "a.jpg")); found {
			t.Errorf("%s: the other spelling is still known", name)
		}
	}
}

// A share may not find a file by its other spelling at all; the names alone
// have to do, on every system.
func TestASpellingIsFoundWithoutAskingForIt(t *testing.T) {
	root := t.TempDir()
	if err := os.Mkdir(filepath.Join(root, withMark), 0o755); err != nil {
		t.Fatal(err)
	}
	file := writeListed(t, filepath.Join(root, withMark, "a.jpg"))
	other := filepath.Join(root, oneLetter, "a.jpg")
	if got := spelling.AsListed(root, other); got != file {
		t.Errorf("listed as %q, want %q", got, file)
	}
	idx, store := newTestIndexer(t, root)
	if err := idx.IndexFile(other); err != nil {
		t.Fatal(err)
	}
	// As an older version left it, on a share that does not answer to it.
	if err := store.respellPath(file, other); err != nil {
		t.Fatal(err)
	}
	drainRun(func(p chan<- Progress) { idx.RunCleanupInFolder(context.Background(), p, oneLetter) })
	if n := countIn(t, store, filepath.Join(root, withMark)); n != 1 {
		t.Errorf("a cleanup left %d photos, want 1", n)
	}
}

func writeListed(t *testing.T, path string) string {
	t.Helper()
	writeIndexJPEG(t, path)
	return path
}
