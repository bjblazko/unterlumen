# Print the open photo — design

*Last modified: 2026-12-18*

## Intent

The owner wants to print the photo that is open in the full view, simply: no
layout, no several photos on a sheet. Today ⌘P prints the whole interface.

## Goals, non-goals

- Goal: the open photo, full size, alone on the sheet, through the system's own
  print dialog (printer, paper, copies).
- Non-goals: contact sheets, margins or captions to choose, printing from a
  grid or a selection, a print dialog of Unterlumen's own.
- Anti-goal: a print CSS for the whole app (`@media print`) — it would have to
  hide every place, panel and dialog and breaks with each new one; the viewer
  may also show only the preview.

## Approaches

1. **Hidden iframe with only the photo** (chosen): the full-size image in an
   `srcdoc` iframe, fitted to the page, then the iframe's `print()`. Prints the
   original resolution, independent of the viewer's DOM.
2. `@media print` on the app — rejected, see anti-goal.
3. Own dialog with paper and fit options — rejected: duplicates the system
   dialog; the owner asked for simple printing.

## Design

- The viewer's ⋯ menu gets **Print… (⌘P)** (Ctrl+P off a Mac) after Download
  original; not for a video.
- ⌘P / Ctrl+P in the full view prints the photo instead of the page.
- The photo is loaded first; a load over 400 ms shows "Preparing the photo for
  printing…" through `Activity` (the viewer's `_watchImageLoad`), a failure says
  so there.
- The page: `@page` margin 10 mm, orientation of the photo (landscape when
  wider than high — Chrome honours it, Safari ignores it), the image centred and
  contained, the file name as the document title (the name a PDF gets).
- The iframe is removed on its `afterprint`, and any one left over at the
  start of the next print.
- Nothing leaves the machine; no new dependency.
