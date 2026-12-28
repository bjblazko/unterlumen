# Ask about galleries when deleting

*Last modified: 2026-12-28*

## Summary

Deleting photos for good says which published galleries and website albums
hold them, and offers to take them out there too.

## Why

The owner deleted a photo from a library and found it still online in a
share-link gallery. A gallery is built from its own copies
([take photos out of a gallery](2026-12-07-take-photos-out-of-a-gallery.md)),
and nothing said so. It is a question, not automatic: originals are also
deleted to tidy up, while the gallery is to stay.

## Details

- `POST /api/channels/galleries/holding` takes what is marked (library photos,
  absolute paths, paths in Folders, folders included) and answers with the
  galleries and the files concerned. `Manager.LeavingWith` counts a photo only
  when its last file goes: one with a copy elsewhere in a library is not asked
  about. An ID from before a crop or a location change is recognised.
- The question stands in Marked for deletion, the only place that deletes:
  *Delete, leave in the gallery* or *Delete and take out of the gallery*.
- Taking out comes first and uploads the page again. When it fails, nothing is
  deleted from disk and the reason stands there.
- `remove-photos` now works for a website's albums too. An album's cover is
  replaced when it was the photo taken out; an album goes with its last photo.

## Limits

- A share-link gallery is known only on the installation that built it.
  Deleting on the other one does not ask about it.
- A photo in no library cannot be matched with a gallery.
- The folder of a Files destination is not asked about: nothing of it is online.

## Acceptance Criteria

- [x] Deleting a photo of a gallery names the gallery and asks.
- [x] Both answers do what they say; Cancel does nothing.
- [x] A failure to take it out deletes nothing.
- [x] A photo in no gallery, or with another copy, is deleted without the question.
