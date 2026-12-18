# Print the open photo

*Last modified: 2026-12-18*

## Summary

The full view prints the photo on screen, alone on the sheet, through the
system's own print dialog: Print… (⌘P) in its ⋯ menu, or ⌘P / Ctrl+P.

## Why

Printing a photo was only possible by printing the whole interface. Simple
printing of the one photo was asked for — no layout, no several photos on a
sheet.

## Details

- A hidden frame holds only the full-size photo (the JPEG the viewer shows for
  HEIF), contained in the page with a 10 mm margin, and the frame is printed.
  Printer, paper and copies are the system dialog's.
- The sheet takes the photo's orientation where the browser honours `@page
  size` (Chrome); Safari leaves it to the dialog.
- The file name is the document's title, so a PDF gets the photo's name.
- A slow load says "Preparing the photo for printing…" in the viewer, a failed
  one says so; nothing for the first 400 ms (ADR-0036).
- One print at a time: asking again while the photo loads does nothing, and
  moving to another photo or closing the view drops a print still loading.
- Videos have no Print. Nothing leaves the machine.
- Tested automatically in Chromium only. Safari and Firefox print a hidden
  frame differently (print outside the click, `afterprint`); try them by hand
  before a release.
- Not part of it: contact sheets, margins or captions to choose, printing from
  a grid or a selection. `@media print` for the app was not used: it would
  have to hide every place and panel, and the viewer may show only the preview.
- Design: `docs/superpowers/specs/2026-12-18-print-photo-design.md`.

## Acceptance Criteria

- [x] The viewer's ⋯ menu has Print… with its key, after Download original
- [x] ⌘P (Mac) / Ctrl+P prints the photo, not the page
- [x] The printed page holds only the photo, full size, titled with its name
- [x] A HEIF photo prints
- [x] A video has no Print
- [x] Printing twice leaves one print frame
- [x] A print still loading is dropped when the view moves on; asking twice prints once
- [ ] Tried by hand in Safari and Firefox
- [x] e2e: `e2e/specs/viewer-print.spec.js`
