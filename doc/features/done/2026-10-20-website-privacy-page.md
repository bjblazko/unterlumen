# Privacy page for published websites

*Last modified: 2026-12-04*

## Summary

Multi-album website channels get a Privacy page (Datenschutzerklärung)
beside About and Imprint: the owner enters its text in the channel
settings, and publishing generates it as a static page linked from every
page of the site. Unterlumen supplies no text of its own; what the page
says is the owner's to write, because only the owner knows how their server
logs and what it keeps.

## Why

A site published with Unterlumen is a public website and needs a privacy
notice in the EU. The server that hosts it typically logs every request
(IP address, time, URL, browser, referring page) and may keep an
anonymized copy for statistics; the owner has to describe that, and today
the only place for it is the imprint text.

## Details

- **Setting:** a Markdown field `sitePrivacy` in the channel config,
  edited in the channel settings' Website tab below the imprint text, as
  `siteAbout` and `siteImprint` are (see
  `done/2026-06-19-website-about-imprint-pages.md`).
- **Output:** `site/privacy.html`, rendered with goldmark at publish and
  rebuild time like `about.html` and `legal.html`; generated only when the
  field is not empty.
- **Links:** "Privacy" in the root `index.html` nav and in the footer of
  every page (root, albums, about, imprint), next to Imprint, whenever the
  page exists. Unlisted galleries link to it too.
- **Not in it:** a template or default text, server log detection, a
  cookie banner (the generated sites set no cookies).

## Acceptance Criteria

- [x] `sitePrivacy` saves to and loads from the channel JSON
- [x] Publishing and "Rebuild site" generate `site/privacy.html` when the
      field is not empty, and remove it when it is emptied
- [x] Root nav and every page's footer link the Privacy page when it exists
- [x] e2e spec: enter a privacy text, publish, the page and its links exist
- [x] README and CHANGELOG mention the new field
