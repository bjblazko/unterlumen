package library

// FolderPerson is someone in the photos below a folder: a named person, or
// a group of faces that look alike and wait for a name. Face is their
// largest face there, so the picture is one from the folder.
type FolderPerson struct {
	Name   string `json:"name,omitempty"`  // empty for a group
	Group  *int64 `json:"group,omitempty"` // the group's number, from 0; nil for a named person
	Photos int    `json:"photos"`
	Face   int64  `json:"face"`
}

// FolderPeople lists who is in the photos below the folder, subfolders
// included, those in the most photos first. Hidden faces are left out.
func (s *Store) FolderPeople(folderAbs string) ([]FolderPerson, error) {
	query, args := s.folderPeopleQuery(folderAbs)
	rows, err := s.db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	people := []FolderPerson{}
	err = scanRows(rows, func() error {
		var p FolderPerson
		var size float64
		if err := rows.Scan(&p.Name, &p.Group, &p.Photos, &p.Face, &size); err != nil {
			return err
		}
		people = append(people, p)
		return nil
	})
	return people, err
}

// folderPeopleQuery takes f.id from the row of MAX, as SQLite does for a
// plain column beside a single MAX. A named face keeps the number of the
// group it came from, so the number counts only for unnamed ones.
func (s *Store) folderPeopleQuery(folderAbs string) (string, []any) {
	where, args := s.photoCond(escapeLikePattern(folderAbs) + "/%")
	return `
		SELECT COALESCE(pe.name, ''), CASE WHEN f.person_id IS NULL THEN f.grp END AS waiting,
		       COUNT(DISTINCT f.photo_id), f.id, MAX(f.w*f.h)
		FROM faces f LEFT JOIN people pe ON pe.id = f.person_id
		WHERE ((f.person_id IS NOT NULL AND f.confirmed = 1)
		       OR (f.person_id IS NULL AND f.confirmed = 0 AND f.grp IS NOT NULL))
		  AND f.photo_id IN (SELECT id FROM photos WHERE status = 'ok'` + where + `)
		GROUP BY f.person_id, waiting
		ORDER BY COUNT(DISTINCT f.photo_id) DESC, pe.name IS NULL, pe.name, waiting`, args
}
