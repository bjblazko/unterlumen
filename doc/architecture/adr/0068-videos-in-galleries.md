# ADR-0068: Videos in galleries, as a copy for the web

*Last modified: 2026-12-21*

## Status

Accepted. Replaces what point 7 of [ADR-0058](0058-videos-listed-and-played-never-edited.md)
said about publishing; the rest of it stands.

## Context

ADR-0058 kept videos out of galleries. The owner asked for share-link
galleries and website albums to hold them, with a preview thumbnail, and for
photos and videos to be told apart on the page by a filter, a line, or both.

A visitor's browser is not known. An original is often HEVC (iPhone), AVI or
MKV, which some or all browsers do not play, in 4K, and with the place it was
taken in its metadata.

## Decision

1. **A published video is a copy made for the web, always.**
   `media.PublishVideo` has the user's own ffmpeg write H.264 and AAC in an
   MP4, at most 1920 pixels on the longer side and 8 Mbit/s, playable while it
   loads. One rule for every source, rather than passing some through: what a
   visitor gets does not depend on the camera. The original is not touched.
2. **All metadata is dropped and only the allowed is written back**, data
   tracks included (an iPhone writes the place there too). The destination's
   EXIF rule decides: *strip* nothing, *keep without GPS* the date, *keep* the
   date and the place.
3. **Photos first, then the videos under a hairline and the heading
   "Videos".** The count in the head, "8 photos · 2 videos", names both, and
   the videos in it are a link down to them. **No filter**: with the two
   already apart it would be a second way to the same place. A page of one
   kind has neither line nor link. It works without a script.
4. **A tile is a still frame with a play mark and the length.** No moving
   preview: a visitor asked for nothing yet, and it would be another file to
   upload. A click plays the video in the lightbox, which goes through photos
   and videos in the order shown; one reached with the arrows waits for its
   play button, and moving on stops it.
5. **What a file is, its name says** (`media.IsVideo`); the register and
   `gallery.json` only gain a `duration`. Galleries published before stay as
   they are and can be read by an older version. The still frame is
   `thumbs/<name>.mp4.jpg`, so a photo of the same name keeps its thumbnail.
6. **The cover is the first photo**, or the still frame of the first video
   when there is none.
7. **The record goes beside the video** as an XMP sidecar, as for a photo
   (ADR-0027), so an album list can be rebuilt. A video and a photo of one
   name in one folder share that sidecar, as a HEIF and a JPEG do.
8. Export… of a selection, rename, crop and location stay without videos.
   A files destination (a folder for Instagram) takes them, in the same copy.

## Consequences

- Publishing a video takes time: 10 seconds of 4K HEVC took 4 seconds on an
  M-series Mac, and a small server is many times slower. The dialog names the
  video while it is converted. The limit is two hours a video.
- An upload may take longer than the five minutes that were its limit; it is
  two hours now, and rsync gives up after 120 seconds without a byte moving.
- An HDR video stays marked as HDR (HLG, BT.2020) in 8 bits; the browser maps
  it. ffmpeg's `zscale`, which would map it here, is missing from Homebrew's.
- Album pages name their stylesheet and lightbox script with a version, so a
  browser that kept the old script does not open a video as a picture.
- A folder added to a gallery brings its videos, unless videos are hidden
  there: nothing is published that is not shown.
- A host with a strict Content-Security-Policy (`default-src 'none'`) has to
  allow `media-src 'self'`, which photos never needed. The README says so.
- **Patents.** H.264 and AAC are encoded by the user's own ffmpeg (or the
  container's, as for the clips of ADR-0058). Unterlumen carries no codec, and
  the assessment there still holds. The person publishing distributes H.264
  video on their site; for free internet video the patent pool has waived
  royalties. Not legal advice.
