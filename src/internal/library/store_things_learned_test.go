package library

import (
	"slices"
	"testing"

	"huepattl.de/unterlumen/internal/things"
)

// removeAs stands for the owner's ×: what RemoveThing does to the index
// once the sidecar is written.
func removeAs(t *testing.T, s *Store, id, thing string) {
	t.Helper()
	if err := s.rememberRemoval(id, thing); err != nil {
		t.Fatal(err)
	}
	if err := s.forgetThing(id, thing); err != nil {
		t.Fatal(err)
	}
}

func dogPhotos(t *testing.T, s *Store, scores map[string]float32) {
	t.Helper()
	var items []FoundThings
	for id, score := range scores {
		insertPhoto(t, s, id, nil, nil)
		items = append(items, FoundThings{PhotoID: id, Things: []things.Found{{Name: "dog", Score: score, Source: "siglip"}}})
	}
	if err := s.SaveFoundThings(items); err != nil {
		t.Fatal(err)
	}
}

func TestThreeRemovalsRaiseAThingsThresholdJustAboveTheSurest(t *testing.T) {
	s := newTestStore(t)
	dogPhotos(t, s, map[string]float32{"a": 0.10, "b": 0.14, "c": 0.12, "keep": 0.30, "weak": 0.13})

	removeAs(t, s, "a", "dog")
	removeAs(t, s, "b", "dog")
	if learned, _ := s.LearnedThings(); len(learned) != 0 {
		t.Fatalf("two removals already learned: %+v", learned)
	}
	removeAs(t, s, "c", "dog")
	learned, _ := s.LearnedThings()
	if len(learned) != 1 || learned[0].Thing != "dog" || learned[0].Removals != 3 {
		t.Fatalf("learned %+v", learned)
	}
	if got := learned[0].Min; got < 0.14 || got > 0.142 {
		t.Errorf("min %.4f, want just above 0.14", got)
	}

	// Of the photos still tagged, only the one the model was less sure of
	// than that is offered for review; nothing is taken by itself.
	past, _ := s.PastPhotosBelow("dog")
	if !slices.Equal(past, []string{"weak"}) {
		t.Errorf("past photos %v, want [weak]", past)
	}
	if names := thingNamesOf(t, s, "weak"); !slices.Equal(names, []string{"dog"}) {
		t.Errorf("weak lost its dog without a review: %v", names)
	}

	if !unsure(things.Found{Name: "dog", Score: 0.13, Source: "siglip"}, s.learnedMins()) {
		t.Error("a new photo as unsure as the removed ones still gets the dog")
	}
	if unsure(things.Found{Name: "dog", Score: 0.13, Source: "detector"}, s.learnedMins()) {
		t.Error("a detector's box was held to SigLIP's threshold")
	}
}

func TestUndoForgetsTheRemovalsSoFar(t *testing.T) {
	s := newTestStore(t)
	dogPhotos(t, s, map[string]float32{"a": 0.1, "b": 0.1, "c": 0.1, "d": 0.1, "e": 0.1, "f": 0.1})
	for _, id := range []string{"a", "b", "c"} {
		removeAs(t, s, id, "dog")
	}
	if err := s.UndoLearned("dog"); err != nil {
		t.Fatal(err)
	}
	if learned, _ := s.LearnedThings(); len(learned) != 0 {
		t.Fatalf("still learned after undo: %+v", learned)
	}
	for _, id := range []string{"d", "e", "f"} {
		removeAs(t, s, id, "dog")
	}
	if learned, _ := s.LearnedThings(); len(learned) != 1 || learned[0].Removals != 3 {
		t.Errorf("three removals after undo: %+v", learned)
	}
}

// The other installation's removals arrive through the sidecar without a
// score: they count, but only a known score sets the threshold.
func TestRemovalsFollowTheSidecar(t *testing.T) {
	s := newTestStore(t)
	dogPhotos(t, s, map[string]float32{"a": 0.1, "b": 0.1, "c": 0.1})
	removeAs(t, s, "a", "dog")
	for _, id := range []string{"b", "c"} {
		if err := s.followRemovals(id, []string{"dog"}); err != nil {
			t.Fatal(err)
		}
	}
	if learned, _ := s.LearnedThings(); len(learned) != 1 || learned[0].Removals != 3 {
		t.Errorf("learned %+v", learned)
	}
	if err := s.followRemovals("a", nil); err != nil { // taken back in the sidecar
		t.Fatal(err)
	}
	if learned, _ := s.LearnedThings(); len(learned) != 0 {
		t.Errorf("a removal taken back still counts: %+v", learned)
	}
}
