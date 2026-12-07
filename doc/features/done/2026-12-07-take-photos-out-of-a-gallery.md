# Take photos out of a published gallery

*Last modified: 2026-12-07*

## Summary

A published share-link gallery shows its photos on its page in Galleries,
and photos can be taken out of it: off the page and the download, their
copies deleted locally and on the upload host, their record gone from the
photos' sidecars.

## Why

The owner wanted two photos off `fotos.boewingnoebel.de/93bfd3…/`: they
deleted the originals and published again, and both were still there. A
share-link gallery is built from its own copies (`gallery.json` and the
exported files), so deleting an original never touched it, and publishing
again rebuilt the page with them. Removing a share-link publication only
dropped the index's keys; and the upload never deletes on the host, since
several destinations share its folder. There was no way to take a photo out.

## Details

- `GET /api/channels/{slug}/galleries/{postID}/photos` lists the gallery's
  photos by file; `…/thumbs/{file}` serves a listed photo's thumbnail from
  the gallery's own folder, so photos whose originals are gone show too.
- `POST …/remove-photos` `{files}` takes them out of `gallery.json`
  (count, `generatedAt`), deletes copy and thumbnail, rebuilds `photos.zip`
  and the page, removes the album from the photos' sidecars and keys
  (`forgetAlbumInPhotos`), and on an rsync destination deletes exactly those
  files under the gallery's folder on the host. Names come from
  `gallery.json`, a file: only a plain name or `thumbs/<name>` is deleted.
- The gallery page (`gallery-photos.js`) shows the photos; a click chooses,
  *Take out of the gallery…* asks in a dialog, then the page is uploaded as
  Publish does.
- Share-link galleries only; a website album's photos leave through
  removing the photo's publication (`removePhotoFromSite`).

## Acceptance Criteria

- [x] The gallery page lists the photos the gallery holds, originals deleted or not
- [x] Taking photos out removes them from the state, the folder, the ZIP and the page
- [x] On an rsync destination their files are deleted on the host and the page uploaded
- [x] Their sidecars no longer record the album
- [x] A name the gallery does not list, or one outside its folder, is refused
- [x] Go tests and an e2e spec
