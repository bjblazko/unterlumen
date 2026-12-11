# ADR-0067: Compressed and revalidated responses

*Last modified: 2026-12-11*

## Status

Accepted.

## Context

A performance review on 2026-12-11 measured the server on a copy of the
owner's largest library (33,000 photos):

- Nothing was compressed. Statistics answered with up to 4.6 MB of JSON
  (Colour space), People statistics 3.0 MB, the map's points 2.1 MB; the
  page loaded 169 scripts and stylesheets, 2.2 MB, plus MapLibre with its
  worker, 1.6 MB.
- The app's own files are embedded in the binary, which gives them no
  modification time, and they were sent with `Cache-Control: no-cache`, so
  the browser had nothing to revalidate with: every page load fetched all
  3.8 MB again.
- A folder's thumbnails (`/api/thumbnail`) had no validator either, so every
  visit sent each again, read again from the NAS.

On a phone over Wi-Fi from the NAS, transfer, not the server, was the cost.

## Decision

- **gzip for text** (`internal/api/transfer`, `Gzip` around the router): JSON,
  JavaScript, CSS, HTML, SVG and other `text/*` with status 200, when the
  client accepts gzip. An event stream, a range request, a response with an
  encoding of its own, images, video, ZIPs and bodies under 1 KB pass as
  they are. The writer flushes through, so progress still arrives. The level
  is `BestSpeed`: on Colour space 43 ms for 2.5 MB against 118 ms for 1.7 MB
  at the default, measured on a Mac; the NAS's CPU is the slower end.
- **Embedded files carry an ETag of their content** (`transfer.Assets`, the
  first 8 bytes of its SHA-256, computed once per file and run). They stay
  `no-cache`, so the browser asks every time, and an unchanged file answers
  304 with no body. A new build changes the tag of every file it changed;
  the `?v=` parameters in `index.html` are no longer what makes an update
  arrive, though they do no harm.
- **A folder's thumbnail is tagged by its photo's file**: start of this
  server, modification time and size, thumbnail size and quality. The tag is
  checked before anything is read. A restart or an update takes every
  thumbnail once more, since a new version may draw them differently.
  Library thumbnails already had `Last-Modified` from their files.

## Consequences

- First load of the page about 1.1 MB instead of 3.8 MB; later loads a few
  kilobytes of 304s. Statistics travel at a third to half their size.
- A compressed response's ETag is weak (`W/`), since its bytes are not the
  file's; revalidation compares weakly and still answers 304.
- Brotli would compress text somewhat better but needs a dependency; not now.
