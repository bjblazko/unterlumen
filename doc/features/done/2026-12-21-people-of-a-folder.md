# People of a folder in the info panel

*Last modified: 2026-12-21*

## Summary

The info panel of a folder lists who is in the photos below it, in a section
that folds, each with the number of photos; a switch adds the groups of faces
nobody has named.

## Why

The owner asked for all recognised people of a folder in its metadata panel,
with counts, and a switch between all grouped faces and only the named ones.

## Details

- `GET /api/library/{id}/people/folder?path=` answers with
  `[{ name | group, photos, face }]`, most photos first, subfolders included.
  `face` is the person's largest face in the folder. Hidden faces are left
  out. The query takes its photos as a set (ADR-0045): 0.04 s for the whole
  of a library with 15,000 faces.
- `folder-people.js` draws the section after Contents. Its switch
  *Named · All* carries both counts and is remembered
  (`info-folder-people-mode`); Named is the default. Twelve rows show first,
  then *Show all*.
- A named row opens the person's page, a group its naming page. On a phone a
  group leads nowhere, since naming is work for the computer.
- In Folders the libraries covering the folder are asked, and the first one
  that knows someone there answers. Without a library there are no faces, so
  there is no section.

## Acceptance Criteria

- [x] People and photo counts show for a folder in a library and in Folders.
- [x] Named · All switches and is remembered; the section folds.
- [x] Hidden faces are left out; a folder without faces has no section.
- [x] Go tests for the query and the route, e2e for the section.
