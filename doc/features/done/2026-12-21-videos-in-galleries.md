# Videos in galleries

*Last modified: 2026-12-21*

## Summary

Share-link galleries and website albums hold videos beside photos, with a
still frame, their length and a player in the page.

## Details

- *Add to gallery…* works on videos, alone or among photos, from the selection
  bar and the full view's ⋯. Counts name both: "3 photos and 1 video".
- Publishing makes a copy every browser plays (H.264, at most 1920 pixels)
  without the metadata the destination does not keep. ffmpeg does it.
- On the page the photos come first, then the videos under a line. The count
  in the head links to them.
- *Download all* holds the videos too. Taking out, rebuilding, moving and
  restoring a gallery treat a video as a photo.

Why it is this way: [ADR-0068](../../architecture/adr/0068-videos-in-galleries.md).

## Acceptance Criteria

- [x] A video can be collected and published to a share-link gallery and a website album
- [x] An AVI, which no browser plays, plays on the published page
- [x] The still frame and the length show on the tile
- [x] Photos and videos are apart; a page of one kind shows no line
- [x] Place and comments of the original are not in the copy unless the destination keeps them
- [x] The page works under `script-src 'self'`
- [x] A gallery built again keeps the length; a website album whose folder is gone comes back with its video
- [x] Galleries published before look and work as they did
