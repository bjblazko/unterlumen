# Galleries read row by row

*Last modified: 2026-12-21*

## Summary

Published galleries and website albums show the oldest photo first and read
like a comic: 1 2 / 3 4 / 5 6.

## Details

See [ADR-0069](../../architecture/adr/0069-galleries-read-row-by-row.md).

## Acceptance Criteria

- [x] Photos stand in the order they were taken, row by row
- [x] The two photos of a row are equally high, neither is cropped
- [x] A photo added later goes where its date puts it; undated ones come last
- [x] The lightbox goes through the same order
- [x] An older gallery is put in order when it is built again
- [x] One column on a phone
