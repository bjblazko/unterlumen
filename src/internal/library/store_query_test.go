package library

import (
	"context"
	"errors"
	"reflect"
	"slices"
	"strings"
	"testing"
)

// listFixture is the stats fixture with a few meta keys: p3 rated, p1
// published under the legacy prefix, p2 in the album "Iceland".
func listFixture(t *testing.T) *Store {
	t.Helper()
	s := statsFixture(t)
	for _, m := range [][3]string{{"p3", "rating", "5"}, {"p1", "published:web", "t"}, {"p2", "built:web:title", "Iceland"}} {
		if err := s.UpsertMeta(m[0], m[1], m[2]); err != nil {
			t.Fatalf("UpsertMeta: %v", err)
		}
	}
	return s
}

func listedIDs(t *testing.T, s *Store, opts ListPhotosOpts) ([]string, int) {
	t.Helper()
	if opts.Limit == 0 {
		opts.Limit = 100
	}
	res, err := s.ListPhotos(context.Background(), opts)
	if err != nil {
		t.Fatalf("ListPhotos(%+v): %v", opts, err)
	}
	ids := []string{}
	for _, p := range res.Photos {
		ids = append(ids, p.ID)
	}
	return ids, res.Total
}

func TestListPhotosFilters(t *testing.T) {
	s := listFixture(t)
	cases := []struct {
		name string
		opts ListPhotosOpts
		want []string
	}{
		{"none: newest first, undated last", ListPhotosOpts{}, []string{"p2", "p1", "p3", "p5"}},
		{"one text filter", ListPhotosOpts{Filters: map[string]string{"Model": "X-T50"}}, []string{"p2", "p1"}},
		{"two text filters", ListPhotosOpts{Filters: map[string]string{"Model": "X-T50", "LensModel": "XF23"}}, []string{"p1"}},
		{"numeric range", ListPhotosOpts{NumericFilters: map[string]NumericFilter{"ISOSpeedRatings": {Min: 100, Max: 300}}}, []string{"p2", "p1"}},
		{"numeric and text", ListPhotosOpts{Filters: map[string]string{"LensModel": "XF23"}, NumericFilters: map[string]NumericFilter{"FNumber": {Min: 1, Max: 2}}}, []string{"p1"}},
		{"35mm focal length", ListPhotosOpts{NumericFilters: map[string]NumericFilter{"FocalLength35": {Min: 30, Max: 40}}}, []string{"p1"}},
		{"35mm falls back to focal length", ListPhotosOpts{NumericFilters: map[string]NumericFilter{"FocalLength35": {Min: 20, Max: 25}}}, []string{"p2"}},
		{"date from", ListPhotosOpts{DateMin: "2024-01-01"}, []string{"p2", "p1"}},
		{"date until leaves out undated photos", ListPhotosOpts{DateMax: "2023-12-31"}, []string{"p3"}},
		{"extension", ListPhotosOpts{ExtFilter: "raf"}, []string{"p2"}},
		{"meta value", ListPhotosOpts{MetaFilters: map[string]string{"rating": "5"}}, []string{"p3"}},
		{"meta key", ListPhotosOpts{MetaExists: []string{"rating"}}, []string{"p3"}},
		{"built: key matches legacy published:", ListPhotosOpts{MetaExists: []string{"built:web"}}, []string{"p1"}},
		{"album title", ListPhotosOpts{AlbumTitle: "Iceland"}, []string{"p2"}},
		{"folder", ListPhotosOpts{PathPrefix: "/lib/2024"}, []string{"p2", "p1"}},
		{"folder is not a pattern", ListPhotosOpts{PathPrefix: "/lib/20_4"}, []string{}},
		{"hour of the day", ListPhotosOpts{Hour: ptr(10)}, []string{"p1", "p3"}},
		{"frame shape", ListPhotosOpts{Aspect: "3:2"}, []string{"p1"}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got, total := listedIDs(t, s, c.opts)
			if !reflect.DeepEqual(got, c.want) || total != len(c.want) {
				t.Errorf("ids = %v (total %d), want %v", got, total, c.want)
			}
		})
	}
}

func TestListPhotosPagesAndKeepsTheTotal(t *testing.T) {
	got, total := listedIDs(t, listFixture(t), ListPhotosOpts{Offset: 1, Limit: 2})
	if !reflect.DeepEqual(got, []string{"p1", "p3"}) || total != 4 {
		t.Errorf("page = %v (total %d), want [p1 p3] (total 4)", got, total)
	}
}

func TestListPhotosCarriesOverlayExif(t *testing.T) {
	res, err := listFixture(t).ListPhotos(context.Background(), ListPhotosOpts{Limit: 100})
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range res.Photos {
		var want map[string]string
		if p.ID == "p1" || p.ID == "p2" {
			want = map[string]string{"FilmSimulation": "Velvia"}
		}
		if !reflect.DeepEqual(p.Exif, want) {
			t.Errorf("%s exif = %v, want %v", p.ID, p.Exif, want)
		}
		if p.ID == "p1" && p.DateTaken != "2024-05-01T10:30:00" {
			t.Errorf("p1 date = %q", p.DateTaken)
		}
	}
}

func TestListPhotosNoMatchIsAnEmptyList(t *testing.T) {
	res, err := listFixture(t).ListPhotos(context.Background(), ListPhotosOpts{ExtFilter: "tiff", Limit: 10})
	if err != nil {
		t.Fatal(err)
	}
	if res.Photos == nil || res.Total != 0 {
		t.Errorf("result = %#v, want an empty list", res)
	}
}

func ptr[T any](v T) *T { return &v }

// A person's photos are listed once per query, not looked for again for
// every photo: as a correlated subquery, a search for someone with many
// faces in a large library took minutes and blocked the library.
func TestPersonFilterIsNotCorrelated(t *testing.T) {
	s := listFixture(t)
	fromSQL, whereSQL, args := newPhotoFilter(ListPhotosOpts{People: []string{"Anna", "Ben"}}).sql()
	rows, err := s.db.Query(`EXPLAIN QUERY PLAN SELECT COUNT(*) `+fromSQL+` WHERE `+whereSQL, args...)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var plan []string
	for rows.Next() {
		var id, parent, unused int
		var detail string
		if err := rows.Scan(&id, &parent, &unused, &detail); err != nil {
			t.Fatal(err)
		}
		plan = append(plan, detail)
	}
	if joined := strings.Join(plan, "; "); strings.Contains(joined, "CORRELATED") {
		t.Fatalf("the person filter runs once per photo: %s", joined)
	}
}

// The EXIF filters of a search are sets read once too: the 35 mm focal
// length was three EXISTS per photo, and a text value was unquoted again for
// every photo of the library.
func TestExifFiltersAreNotCorrelated(t *testing.T) {
	s := listFixture(t)
	fromSQL, whereSQL, args := newPhotoFilter(ListPhotosOpts{
		Filters:        map[string]string{"Model": "X-T50", "LensModel": "XF23"},
		NumericFilters: map[string]NumericFilter{"FocalLength35": {Min: 30, Max: 40}},
	}).sql()
	rows, err := s.db.Query(`EXPLAIN QUERY PLAN SELECT COUNT(*) `+fromSQL+` WHERE `+whereSQL, args...)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var plan []string
	for rows.Next() {
		var id, parent, unused int
		var detail string
		if err := rows.Scan(&id, &parent, &unused, &detail); err != nil {
			t.Fatal(err)
		}
		plan = append(plan, detail)
	}
	if joined := strings.Join(plan, "; "); strings.Contains(joined, "CORRELATED") {
		t.Fatalf("an EXIF filter runs once per photo: %s", joined)
	}
}

func TestThingFilterIsNotCorrelated(t *testing.T) {
	s := listFixture(t)
	fromSQL, whereSQL, args := newPhotoFilter(ListPhotosOpts{Things: []string{"dog", "sea"}}).sql()
	scope, scopeArgs := Filter{Things: []string{"tree"}}.Cond("p.id")
	rows, err := s.db.Query(`EXPLAIN QUERY PLAN SELECT COUNT(*) `+fromSQL+` WHERE `+whereSQL+scope, append(args, scopeArgs...)...)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var plan []string
	for rows.Next() {
		var id, parent, unused int
		var detail string
		if err := rows.Scan(&id, &parent, &unused, &detail); err != nil {
			t.Fatal(err)
		}
		plan = append(plan, detail)
	}
	joined := strings.Join(plan, "; ")
	if strings.Contains(joined, "CORRELATED") || !strings.Contains(joined, "photo_things_thing") {
		t.Fatalf("the thing filter does not use its index once: %s", joined)
	}
}

func TestListPhotosStopsWhenTheAskerHasGone(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := listFixture(t).ListPhotos(ctx, ListPhotosOpts{Limit: 10}); !errors.Is(err, context.Canceled) {
		t.Fatalf("err = %v, want context.Canceled", err)
	}
}

func TestRatingFilterIsNotCorrelated(t *testing.T) {
	s := listFixture(t)
	for _, rating := range []string{"3", RatingNone} {
		fromSQL, whereSQL, args := newPhotoFilter(ListPhotosOpts{}).sql()
		scope, scopeArgs := Filter{Rating: rating}.Cond("p.id")
		rows, err := s.db.Query(`EXPLAIN QUERY PLAN SELECT COUNT(*) `+fromSQL+` WHERE `+whereSQL+scope, append(args, scopeArgs...)...)
		if err != nil {
			t.Fatal(err)
		}
		var plan []string
		for rows.Next() {
			var id, parent, unused int
			var detail string
			rows.Scan(&id, &parent, &unused, &detail) //nolint:errcheck
			plan = append(plan, detail)
		}
		rows.Close()
		if joined := strings.Join(plan, "; "); strings.Contains(joined, "CORRELATED") {
			t.Fatalf("the rating filter %s runs once per photo: %s", rating, joined)
		}
	}
}

func TestRatingFilterCountsStars(t *testing.T) {
	s := listFixture(t)
	res, _ := s.ListPhotos(context.Background(), ListPhotosOpts{Limit: 1000})
	if len(res.Photos) < 3 {
		t.Skip("the fixture has too few photos")
	}
	ids := []string{res.Photos[0].ID, res.Photos[1].ID}
	s.UpsertExifIndex(ids[0], map[string]string{"Rating": "4"}, nil) //nolint:errcheck
	s.UpsertExifIndex(ids[1], map[string]string{"Rating": "2"}, nil) //nolint:errcheck
	count := func(r string) int {
		got, err := s.ListPhotos(context.Background(), ListPhotosOpts{Limit: 1000, Scope: Filter{Rating: r}})
		if err != nil {
			t.Fatal(err)
		}
		return got.Total
	}
	if n := count("3"); n != 1 {
		t.Errorf("3 stars and more: %d photos, want 1", n)
	}
	if n := count("2"); n != 2 {
		t.Errorf("2 stars and more: %d photos, want 2", n)
	}
	if n := count(RatingNone); n != len(res.Photos)-2 {
		t.Errorf("without stars: %d photos, want %d", n, len(res.Photos)-2)
	}
}

// The field names come sorted and once each, read by skipping through the
// index rather than reading all of it.
func TestExifFieldsAreSortedAndDistinct(t *testing.T) {
	got, err := listFixture(t).ExifFields()
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"FNumber", "FilmSimulation", "FocalLength", "FocalLengthIn35mmFilm", "ISOSpeedRatings", "LensModel", "Model"}
	for _, w := range want {
		if !slices.Contains(got, w) {
			t.Errorf("missing %s in %v", w, got)
		}
	}
	if !slices.IsSorted(got) || len(slices.Compact(slices.Clone(got))) != len(got) {
		t.Errorf("not sorted and distinct: %v", got)
	}
}
