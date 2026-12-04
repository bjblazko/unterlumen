package library

import (
	"database/sql"
	"errors"
	"slices"
)

// Learning from removals (ADR-0066): when the owner has taken a thing away
// from enough photos of a library, the library asks the model to be surer
// of it before it finds it in a photo looked at later. Photos already
// tagged keep it until the owner reviews them.

// learnFrom is how many removals of a thing make the library learn from
// them: one may be a dog painted on a mug.
const learnFrom = 3

// learnedMargin puts the learned threshold just above the surest removal.
const learnedMargin = 0.001

// Learned is what a library learned about one thing from its removals.
type Learned struct {
	Thing    string  `json:"thing"`
	Removals int     `json:"removals"` // counted since an undo
	Min      float32 `json:"min"`      // the model must be at least this sure
}

// rememberRemoval records the owner's removal of thing from the photo, with
// how sure the model was of it, while the index still knows.
func (s *Store) rememberRemoval(photoID, thing string) error {
	var score sql.NullFloat64
	var source sql.NullString
	err := s.db.QueryRow(`SELECT score, source FROM photo_things WHERE photo_id = ? AND thing = ?`, photoID, thing).Scan(&score, &source)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	_, err = s.db.Exec(`INSERT INTO photo_things_not(photo_id, thing, score, source) VALUES(?,?,?,?)
		ON CONFLICT(photo_id, thing) DO UPDATE SET
			score = COALESCE(excluded.score, photo_things_not.score),
			source = COALESCE(excluded.source, photo_things_not.source)`,
		photoID, thing, score, source)
	return err
}

// followRemovals makes the photo's removals what its sidecar says: one the
// other installation made arrives without a score, one taken back goes.
func (s *Store) followRemovals(photoID string, not []string) error {
	have, err := s.removalsOf(photoID)
	if err != nil {
		return err
	}
	for _, thing := range have {
		if !slices.Contains(not, thing) {
			if _, err := s.db.Exec(`DELETE FROM photo_things_not WHERE photo_id = ? AND thing = ?`, photoID, thing); err != nil {
				return err
			}
		}
	}
	for _, thing := range not {
		if !slices.Contains(have, thing) {
			if _, err := s.db.Exec(`INSERT OR IGNORE INTO photo_things_not(photo_id, thing) VALUES(?,?)`, photoID, thing); err != nil {
				return err
			}
		}
	}
	return nil
}

func (s *Store) removalsOf(photoID string) ([]string, error) {
	rows, err := s.db.Query(`SELECT thing FROM photo_things_not WHERE photo_id = ?`, photoID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var thing string
		if err := rows.Scan(&thing); err != nil {
			return nil, err
		}
		out = append(out, thing)
	}
	return out, rows.Err()
}

// LearnedThings lists the things this library has learned to be surer of:
// those removed from at least learnFrom photos since an undo, at least one
// of them found by SigLIP with a known score. A detector's box is not
// learned from; its score means something else.
func (s *Store) LearnedThings() ([]Learned, error) {
	rows, err := s.db.Query(`
		SELECT n.thing, COUNT(*) - COALESCE(u.removals, 0),
		       MAX(CASE WHEN n.source = 'siglip' THEN n.score END)
		FROM photo_things_not n LEFT JOIN thing_learning_undone u ON u.thing = n.thing
		GROUP BY n.thing
		HAVING COUNT(*) - COALESCE(u.removals, 0) >= ? AND MAX(CASE WHEN n.source = 'siglip' THEN n.score END) IS NOT NULL
		ORDER BY n.thing`, learnFrom)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Learned{}
	for rows.Next() {
		var l Learned
		var surest float64
		if err := rows.Scan(&l.Thing, &l.Removals, &surest); err != nil {
			return nil, err
		}
		l.Min = float32(surest) + learnedMargin
		out = append(out, l)
	}
	return out, rows.Err()
}

// learnedMins are LearnedThings as a thing's least score.
func (s *Store) learnedMins() map[string]float32 {
	learned, err := s.LearnedThings()
	if err != nil {
		return nil
	}
	mins := make(map[string]float32, len(learned))
	for _, l := range learned {
		mins[l.Thing] = l.Min
	}
	return mins
}

// UndoLearned stops learning from the removals of thing made so far; it
// starts again after learnFrom more.
func (s *Store) UndoLearned(thing string) error {
	_, err := s.db.Exec(`INSERT INTO thing_learning_undone(thing, removals)
		SELECT ?, COUNT(*) FROM photo_things_not WHERE thing = ?
		ON CONFLICT(thing) DO UPDATE SET removals = excluded.removals`, thing, thing)
	return err
}

// PastPhotosBelow lists the photos that have thing from SigLIP with a score
// below what the library learned: those a review would take it from. The
// owner's own and the other installation's are alike here, since the
// sidecar is one.
func (s *Store) PastPhotosBelow(thing string) ([]string, error) {
	mins := s.learnedMins()
	min, ok := mins[thing]
	if !ok {
		return []string{}, nil
	}
	rows, err := s.db.Query(`SELECT t.photo_id FROM photo_things t JOIN photos p ON p.id = t.photo_id
		WHERE t.thing = ? AND t.source = 'siglip' AND t.score < ? AND p.status = 'ok'
		ORDER BY p.date_taken`, thing, min)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []string{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}
