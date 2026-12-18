# Print the open photo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Print the photo open in the full view, alone on the sheet, through the system print dialog.

**Architecture:** A small module `photo-print.js` puts one image into a hidden `srcdoc` iframe and calls that iframe's `print()`. The viewer loads the full-size image first (with its usual `Activity` wait words), then hands it over; the ⋯ menu and ⌘P/Ctrl+P start it.

**Tech Stack:** vanilla JS, Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-18-print-photo-design.md`

## Global Constraints

- Sentence case, no exclamation marks; every visible word through `t()`, German in `src/web/i18n/de.js`.
- Waits only through `Activity` (nothing before 400 ms, no spinner).
- No network call to another host, no new dependency.
- New script tags in `src/web/index.html` carry `?v=1`; bump `?v=` of every changed script.
- Viewer key handling stays behind its existing guards (dialog, crop/face tool, `_isInputFocused`).

## Review Focus

- A video open in the viewer: no Print item, ⌘P does nothing special (browser default is fine) — tested in Task 2.
- ⌘P while typing in the info panel (a face's name): the guard returns first, nothing prints — covered by the existing guard order; Task 2 places the case after it.
- Printing twice without the dialog closing (stubbed print fires no `afterprint`): only one print iframe in the DOM — tested in Task 1.
- A HEIF photo: the viewer's image URL serves a JPEG, so it prints — tested in Task 2.
- A photo that fails to load: the wait line says so, no print call — left to review (needs a broken fixture).

---

### Task 1: `printImage` in its own module

**Files:**
- Create: `src/web/js/photo-print.js`
- Modify: `src/web/index.html` (script tag before `viewer.js`)
- Test: `e2e/specs/viewer-print.spec.js`

**Interfaces:**
- Produces: `printImage(src: string, { title: string, landscape: boolean }): void` — global function.

- [ ] **Step 1: Write the failing test** `printImage puts one image alone in a frame and prints it` in `e2e/specs/viewer-print.spec.js`. `page.addInitScript` (runs in child frames too) replaces `window.print` in every frame by a recorder: in a frame (`window !== window.top`) it pushes `{ src: document.querySelector('img')?.src, title: document.title, css: document.querySelector('style')?.textContent }` onto `window.top.__prints`. Call `printImage('/favicon.svg' or any served image, { title: 'a.jpg', landscape: true })` twice via `page.evaluate`, wait for `__prints.length === 2`. Assert: both entries' `src` end with the image path, `title === 'a.jpg'`, `css` contains `size: landscape` and `margin: 10mm`; `document.querySelectorAll('iframe.print-frame').length === 1`.
- [ ] **Step 2:** Run `cd e2e && npx playwright test specs/viewer-print.spec.js` — FAIL, `printImage is not defined`.
- [ ] **Step 3: Implement `printImage`.** Remove any existing `iframe.print-frame`; create an `iframe.print-frame` (`aria-hidden`, `position:fixed; width:0; height:0; border:0; visibility:hidden`), `srcdoc` with escaped title, `<style>@page { size: landscape|portrait; margin: 10mm } html, body { margin: 0; height: 100% } img { display: block; width: 100%; height: 100%; object-fit: contain }</style>` and `<img>`; on the iframe's `load`, wait for the img to decode, then `contentWindow.addEventListener('afterprint', () => frame.remove(), { once: true })`, `contentWindow.focus()`, `contentWindow.print()`. Use `escapeHtml` for title and src.
- [ ] **Step 4:** Run the spec — PASS.
- [ ] **Step 5: Commit** `feat(viewer): print one image through a hidden frame`.

### Task 2: Print from the viewer

**Files:**
- Modify: `src/web/js/viewer.js` (method `printPhoto()`, key case in the key handler), `src/web/js/viewer-menu.js` (`_viewItems`), `src/web/i18n/de.js`, `src/web/index.html` (`?v=`)
- Test: `e2e/specs/viewer-print.spec.js`

**Interfaces:**
- Consumes: `printImage(src, { title, landscape })`.
- Produces: `Viewer.printPhoto(): void`; menu item `id: 'print'`.

- [ ] **Step 1: Write the failing tests** in the same spec, with the recorder from Task 1 and `openInFolder` as in `viewer-download.spec.js`:
  - `Print in the ⋯ menu prints the open photo`: open `GPS_IMAGE`, click `.viewer .menu-btn` then `.menu [data-id="print"]`; one recorded print whose `src` contains the viewer's image URL (`/api/image`) and whose `title === GPS_IMAGE`.
  - `⌘P / Ctrl+P prints the photo, not the page`: `page.keyboard.press('ControlOrMeta+p')`; one recorded print as above.
  - `a HEIF photo prints`: same through the menu with `HIF_IMAGE`; recorded img loaded (record `naturalWidth` too, `> 0`).
  - `a video has no Print`: open the fixtures' video (see `helpers/fixtures.js`), open ⋯, `[data-id="print"]` has count 0.
- [ ] **Step 2:** Run — FAIL (no item).
- [ ] **Step 3: Implement.**
  - `Viewer.printPhoto()`: return for a video; `const img = new Image(); img.src = this._currentImageURL();` `this._watchImageLoad(img, <the viewer's stage element, as _swapInFullImage uses>, { busy: t('Preparing the photo for printing…'), failed: t('This photo could not be printed. The file may be damaged or in a format this installation cannot convert.') })`; on load `printImage(img.src, { title: filename, landscape: img.naturalWidth > img.naturalHeight })`.
  - Key handler: `case 'p': case 'P':` — only with `App.keyboard.isMac ? e.metaKey : e.ctrlKey`, not a video; `preventDefault()`, `this.printPhoto()`.
  - `_viewItems`: after `download`, for a non-video `{ id: 'print', label: \`${t('Print…')} (${App.keyboard.isMac ? '⌘P' : 'Ctrl+P'})\`, onSelect: () => v.printPhoto() }`.
  - `de.js`: `"Print…": "Drucken…"`, `"Preparing the photo for printing…": "Das Foto wird für den Druck vorbereitet…"`, the failure sentence in German.
- [ ] **Step 4:** Run the spec, then `viewer-menu.spec.js` and `viewer.spec.js` — PASS.
- [ ] **Step 5: Docs** — feature doc `doc/features/done/2026-12-18-print-photo.md` (Summary, Details, Acceptance Criteria), CHANGELOG `## [Unreleased]` → `### Added`, README viewer section one line.
- [ ] **Step 6: Commit** `feat(viewer): print the open photo`.
