package library

import (
	"image/color"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"huepattl.de/unterlumen/internal/faces"
)

// folderPeopleFixture: trip_1 holds Anna's face in two photos, one of them in
// a subfolder with her face twice, and a stranger in one; tripx1, whose name
// the pattern "trip_1" would match too, holds her once more.
func folderPeopleFixture(t *testing.T) (*Store, string) {
	t.Helper()
	s, dir := newTestStore(t), t.TempDir()
	big := face(0.5, 0)
	big.W, big.H = 0.4, 0.4
	for _, p := range []struct {
		id, rel string
		faces   []faces.Face
	}{
		{"a1photo", "trip_1/a.jpg", []faces.Face{face(0.1, 0), face(0.6, 1)}},
		{"b1photo", "trip_1/day/b.jpg", []faces.Face{face(0.1, 0), big}},
		{"c1photo", "tripx1/c.jpg", []faces.Face{face(0.1, 0)}},
	} {
		path := filepath.Join(dir, p.rel)
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		addPhotoWithThumb(t, s, dir, p.id, path, color.RGBA{})
		if err := s.SaveFoundFaces([]FoundFaces{{PhotoID: p.id, Faces: p.faces, Names: make([]string, len(p.faces))}}); err != nil {
			t.Fatal(err)
		}
	}
	if err := s.Regroup(); err != nil {
		t.Fatal(err)
	}
	return s, filepath.Join(dir, "trip_1")
}

func folderPeople(t *testing.T, s *Store, folder string) []FolderPerson {
	t.Helper()
	p, err := s.FolderPeople(folder)
	if err != nil {
		t.Fatal(err)
	}
	return p
}

func TestFolderPeopleCountsPhotosBelowTheFolder(t *testing.T) {
	s, trip := folderPeopleFixture(t)
	got := folderPeople(t, s, trip)
	if len(got) != 2 || got[0].Photos != 2 || got[1].Photos != 1 {
		t.Fatalf("people %+v, want one in 2 photos and one in 1", got)
	}
	for _, p := range got {
		if p.Name != "" || p.Group == nil {
			t.Errorf("%+v, want a group nobody named", p)
		}
	}
	var size float64
	s.db.QueryRow(`SELECT w FROM faces WHERE id = ?`, got[0].Face).Scan(&size) //nolint:errcheck
	if size != 0.4 {
		t.Errorf("shown by a face %v wide, want the largest, 0.4", size)
	}
}

func TestFolderPeopleTellsNamedFromWaitingAndLeavesHiddenOut(t *testing.T) {
	s, trip := folderPeopleFixture(t)
	before := folderPeople(t, s, trip)
	ids := func(grp int64) (out []int64) {
		refs, err := s.GroupFaces(grp)
		if err != nil {
			t.Fatal(err)
		}
		for _, r := range refs {
			out = append(out, r.ID)
		}
		return out
	}
	stranger := ids(*before[1].Group)
	if _, err := s.NameFaces(ids(*before[0].Group), "Anna"); err != nil {
		t.Fatal(err)
	}
	got := folderPeople(t, s, trip)
	if len(got) != 2 || got[0].Name != "Anna" || got[0].Group != nil || got[0].Photos != 2 || got[1].Group == nil {
		t.Fatalf("people %+v, want Anna in 2 photos and a group", got)
	}
	if _, err := s.db.Exec(`UPDATE faces SET confirmed = 1 WHERE id = ?`, stranger[0]); err != nil {
		t.Fatal(err)
	}
	if got = folderPeople(t, s, trip); len(got) != 1 {
		t.Fatalf("people %+v, want the hidden face left out", got)
	}
}

func TestFolderPeopleIsNotCorrelated(t *testing.T) {
	s := newTestStore(t)
	query, args := s.folderPeopleQuery("/lib")
	rows, err := s.db.Query(`EXPLAIN QUERY PLAN `+query, args...)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	for rows.Next() {
		var id, parent, unused int
		var detail string
		if err := rows.Scan(&id, &parent, &unused, &detail); err != nil {
			t.Fatal(err)
		}
		if strings.Contains(detail, "CORRELATED") {
			t.Fatalf("runs once per face: %s", detail)
		}
	}
}
