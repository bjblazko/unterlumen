# ADR-0069: Galleries read row by row, oldest photo first

*Last modified: 2026-12-21*

## Status

Accepted

## Context

A published page laid its photos out in two CSS columns: the second photo
stood below the first, and the right column began half way through the
gallery. The order was that of collecting. The owner expects a page to read
like a comic: row by row, from the oldest photo to the newest.

## Decision

1. **Order is the capture time, ascending**, for share-link galleries and
   website albums, with no setting. A photo added later goes where its date
   puts it. One without a date comes last. Photos and videos are ordered each
   on their own, since videos stand below (ADR-0068).
2. **Rows of two.** The generator writes the rows; a tile's `flex-grow` is its
   proportions, so the two of a row are equally high and nothing is cropped.
   One left over keeps to its half. A phone shows one column in the same
   order. No script is involved.
3. **The capture time is stored** as `takenAt` in `gallery.json` and the album
   register, because a gallery keeps photos whose original is deleted. Neither
   file is uploaded, and the page does not show the time.
4. **Galleries published before** are put in order when they are built again;
   missing times are read from the libraries by photo ID.

## Consequences

- A portrait beside a landscape is narrower than its neighbour.
- Proportions are read from the thumbnails each time a page is built.
- Rebuilding a website also reorders its older albums, in the shared register.
- Alternatives: a grid with equal cells crops or leaves gaps; masonry by CSS is
  not in every browser; ordering columns by script fails without it.
