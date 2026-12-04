# ADR-0065: Turning a photo — JPEG by its tag, the rest by its pixels

*Last modified: 2026-12-04*

## Status

Accepted. Amends [ADR-0020](0020-heic-crop-pipeline.md), which only read a
photo's orientation.

## Context

A photo the camera saved sideways, or one taken straight down, should be set
right in the viewer, the way Crop changes a photo in place
(`doc/features/done/2026-11-15-rotate.md`). There are two ways to turn a file:

1. **Change only its orientation.** The pixels stay, nothing is lost, and it
   takes a moment. Every reader has to apply the tag; Unterlumen does for
   thumbnails, the viewer, statistics and face regions, and browsers do for
   JPEG.
2. **Turn the pixels and write the file anew**, as Crop does: decode upright,
   turn, encode, orientation 1. It works the same for every format but costs
   one generation of lossy compression each time.

HEIF stores its rotation either in an `irot` box (Apple) or only in its
embedded EXIF (Fujifilm, ADR-0020), and the decoders disagree about which
they apply. Writing one of them safely, without a second rotation by another
decoder, is not something Unterlumen can do with the tools it has. A lossless
JPEG transform of the pixels (jpegtran) would be a new helper program.

## Decision

- **JPEG: the orientation tag.** `exiftool -n -Orientation=N` with N the
  present orientation composed with the turn (`media.turnOrientation`):
  orientations 1, 6, 3, 8 are the stored picture turned 0–3 quarters
  clockwise, and 2, 7, 4, 5 the same after a mirror, so a turn moves along
  its row. No pixel changes. Face regions in the sidecar are kept for the
  stored picture (ADR-0051), so they stay right without being touched.
- **PNG, WebP, GIF and HEIF: the pixels**, through the pipeline Crop uses
  (`media.editUpright`): decode upright, turn, encode, copy the metadata with
  orientation cleared. HEIF is decoded upright by sips and written by sips,
  so there is no `irot` box and no stale tag afterwards; it needs macOS
  (`media.ErrHEIFNeedsSips`). The face regions Unterlumen keeps in the
  sidecar are turned with the picture and written with orientation 1 and the
  new size, after the file — a failed turn leaves both as they were. A
  sidecar with another program's regions refuses the turn
  (`media.ErrRotateForeignRegions`): Unterlumen cannot rewrite them and they
  would end up beside the faces.
- **One endpoint, `POST /api/rotate`** `{ path, quarters }` with a
  browse-root relative path and 1 (right), 2 (upside down) or 3 (left).
  After the turn it evicts the file's cached pictures, invalidates its
  folder's scan, and indexes the file in every library that holds it: a turn
  is new content, so a new photo ID, and `Indexer.retire` records the old
  one (ADR-0052), which old addresses still reach through `CurrentPhotoID`.
- **In the viewer**: R turns right, Shift+R left; the ⋯ menu has Rotate
  right, Rotate left and Turn upside down, where the photo may be changed
  (not read-only, not a video). A HEIF on an installation without sips shows
  the items disabled with the reason. The viewer remembers which photos were
  changed in the page (`Viewer.changedAt`) and gives their pictures and
  every thumbnail of them a new address, since a browser keeps an image it
  showed for as long as the page is open, whatever the server answers.
- **A library photo's file** is looked up (`_currentFilePath`) before the
  turn — and before a crop: a library's viewer key is relative to the
  library's folder, not the served one.

## Consequences

- Turning a JPEG is lossless and repeatable; a program that ignores EXIF
  orientation shows it as stored. Every program Unterlumen hands photos to
  (browsers, exiftool, sips) honours it.
- Turning any other format costs a re-encode each time, as a crop does.
- Several photos at once is not offered; it would run in `ProgressDialog`.
