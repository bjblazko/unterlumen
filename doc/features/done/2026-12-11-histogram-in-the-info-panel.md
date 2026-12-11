# Histogram and tones in the info panel

*Last modified: 2026-12-11*

## Summary

The info panel opens with the photo's histogram, as brightness or as red,
green and blue, and below it what can be read from it: how bright, how much
contrast, the tonal range, what is clipped, how colourful, its colour cast
and its main colours.

## Why

The owner asked for a histogram at the top of the metadata, switchable
between RGB and brightness, and for other colour and contrast readings of
the photo there.

## Details

- Measured in the browser from a decoded 320-pixel thumbnail
  (`/api/thumbnail?quality=high`, cached on disk), or a library photo's own
  thumbnail; never the camera's embedded preview, which is often 160 pixels
  wide and toned differently. Nothing leaves the machine and nothing is
  stored; the last 60 photos are remembered in the page.
- `photo-tones.js` (pure): histograms of brightness (Rec. 709 weights) and
  of R, G and B; mean brightness and its key (low key below 30 %, high key
  above 65 %); contrast from the spread of brightness (low below 0.15,
  high above 0.28); tonal range as the 1st and 99th percentile; clipped as
  the share of pixels with every channel ≤ 2 or any ≥ 253; colourfulness
  after Hasler and Süsstrunk (2003); the colour cast from the photo's mean
  in OKLab (warm/cool on the blue–yellow axis, green/magenta tint); main
  colours as the 12 hue sectors of OKLCh and grey that take at least 5 %,
  named as Statistics names them.
- `info-histogram.js` draws a 256-bin curve, lightly smoothed (a small
  thumbnail leaves a comb), scaled to its highest bin but the two ends so a
  clipped black or white does not flatten the rest. The view (Brightness ·
  RGB) is remembered (`info-histogram-mode`), and the section folds like the
  others. Videos have no histogram.
- The RGB colours are a recorded deviation in ADR-0030 ("A histogram's
  channels").

## Acceptance Criteria

- [x] The histogram is the first section after the title, for photos in
      folders and in libraries, in the viewer and beside the grid.
- [x] Brightness · RGB switches the curve and is remembered.
- [x] Brightness, contrast, tonal range, clipping, colourfulness, colour cast
      and main colours are shown, in English and German.
- [x] Readings are tested on known pixels; e2e covers the section.
