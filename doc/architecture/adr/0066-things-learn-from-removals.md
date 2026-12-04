# ADR-0066: Things learn from removals, per library

*Last modified: 2026-12-04*

## Status

Accepted. Builds on [ADR-0054](0054-things-found-on-this-computer.md) and
[ADR-0055](0055-siglip2-quality-and-languages.md).

## Context

A × on a thing in the info panel takes it from that one photo and writes it
into the sidecar's `ul:ThingsNot`, so no pass finds it there again. The
model learned nothing from it: a cat called "dog" had to be removed from
every cat photo. Face suggestions already learn from No's (ADR-0051).

Raising a threshold can be applied to photos looked at later, or also to
photos already tagged. The second rewrites sidecars the owner never
touched, which the other installation shares, and may take right tags that
happened to score low — a decision the owner wants to make photo by photo.

## Decision

- **What a removal records.** The index keeps every removal in
  `photo_things_not` (photo, thing), with the model's score and source while
  the index still holds them (`Store.rememberRemoval`, before the row goes).
  A scan makes the table follow the sidecar's `ul:ThingsNot`
  (`Store.followRemovals`): the other installation's removals arrive without
  a score, and a removal taken back goes. Rows go with their photo.
- **When it learns.** A thing removed from at least **three** photos of a
  library (since an undo) is learned, if at least one removal has a SigLIP
  score. Its threshold in that library becomes the surest removal's score
  plus 0.001 (`Store.LearnedThings`). A detector's box has a score on
  another scale and is neither learned from nor held to it.
- **Where it applies.** Only to photos a things pass looks at from then on
  (`unsure`, in `findThingsIn`): the learned thresholds are read once a
  pass. What the other installation found and wrote is taken over as it is.
- **Undo** records the number of removals so far
  (`thing_learning_undone`); learning starts again after three more.
- **Past photos only by review.** Statistics › Things › *Learned from your
  removals* lists what each library learned, with *Review past photos…*:
  the photos tagged with the thing by SigLIP below the learned threshold
  (`Store.PastPhotosBelow`), all shown, all marked to lose it; a click keeps
  one. Confirming takes the thing away photo by photo through the info
  panel's own removal, sidecar first, in `ProgressDialog`. Nothing is
  taken without it.
- API: `GET /api/library/things/learned`,
  `DELETE /api/library/{id}/things/learned/{thing}`,
  `GET /api/library/{id}/things/learned/{thing}/past`.

## Consequences

- One × is still only that photo; three teach the library, and a review
  can clean up the past without a hidden batch rewrite.
- A threshold is set by the surest removal only, so a single removal of a
  very sure tag raises it a lot; Undo is the way back.
- Learned thresholds are per library and per installation's index; the
  removals themselves travel in the sidecars, so both installations learn
  the same once both have seen them (scores only where they were removed).
