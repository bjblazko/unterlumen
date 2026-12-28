// gallery-photos.js — the photos and videos a published share-link gallery holds, on
// its page in Galleries, and taking some of them out. The gallery is built
// from its own copies, so deleting an original or publishing again keeps a
// photo in it (Marked for deletion asks); this is how one leaves: out of the page and the download,
// its copies deleted here and on the upload host.

const GalleryPhotosAPI = {
    base(row) {
        return `/api/channels/${encodeURIComponent(row.channelSlug)}/galleries/${encodeURIComponent(row.postID)}`;
    },
    async list(row) {
        const r = await fetch(`${this.base(row)}/photos`);
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    thumbURL(row, file) {
        return `${this.base(row)}/thumbs/${encodeURIComponent(file)}`;
    },
    async remove(row, files) {
        const r = await fetch(`${this.base(row)}/remove-photos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ files }),
        });
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    // The galleries that hold what is about to be deleted for good.
    async holding(going) {
        const r = await fetch('/api/channels/galleries/holding', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(going),
        });
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
};

// takeOutOfGalleries takes files out of galleries ({ channelSlug,
// channelHandler, postID, files }) and uploads each changed destination once,
// as Publish does, where an upload is set up. It throws at the first that fails.
async function takeOutOfGalleries(galleries) {
    for (const g of galleries) {
        const result = await GalleryPhotosAPI.remove(g, g.files);
        if (result.remoteDeleteError) throw new Error(t('Taken out here, but not all of it on the host: {err}', { err: serverText(result.remoteDeleteError) }));
    }
    for (const slug of new Set(galleries.filter(g => g.channelHandler === 'rsync').map(g => g.channelSlug))) {
        const up = await ChannelAPI.deploy(slug);
        if (up && up.ok === false) throw new Error(t('Taken out, but the page was not uploaded: {err}', { err: serverText(up.error || '') }));
    }
}

class GalleryPhotos {
    // pane: the Galleries place, whose gallery page is open.
    constructor(pane, row, el) {
        this._pane = pane;
        this._row = row;
        this._el = el;
        this._chosen = new Set();
    }

    async render() {
        Activity.in(this._el, t('Reading the gallery\'s photos…'));
        try {
            this._photos = await GalleryPhotosAPI.list(this._row);
        } catch (err) {
            this._el.innerHTML = `<div class="gal-error">${escapeHtml(t('Could not read the gallery\'s photos: {err}', { err: err.message }))}</div>`;
            return;
        }
        this._el.innerHTML = `
            <h2 class="gal-section-title">${t('In the gallery: {photos}', { photos: photosAndVideosText(this._photos.length, this._photos.filter(p => p.video).length) })}</h2>
            <div class="gal-photo-grid">${this._photos.map(p => `
                <button type="button" class="gal-photo" data-file="${escapeHtml(p.file)}" aria-pressed="false" title="${escapeHtml(p.file)}">
                    ${p.hasThumb ? `<img src="${escapeHtml(GalleryPhotosAPI.thumbURL(this._row, p.file))}" alt="" loading="lazy">` : ''}
                    ${videoBadgeHTML(p, p)}
                </button>`).join('')}</div>
            <div class="gal-photos-actions">
                <button type="button" class="btn btn-sm" id="gal-photos-remove" disabled>${t('Take out of the gallery…')}</button>
                <span class="form-hint">${t('Click photos to choose them. Deleting an original or publishing again leaves a photo in the gallery; this takes it out.')}</span>
            </div>
            <p class="gal-photos-note" role="status"></p>`;
        this._el.querySelectorAll('.gal-photo').forEach(btn => btn.addEventListener('click', () => this._toggle(btn)));
        this._el.querySelector('#gal-photos-remove').addEventListener('click', () => this._confirm());
    }

    _toggle(btn) {
        const file = btn.dataset.file;
        if (this._chosen.has(file)) this._chosen.delete(file); else this._chosen.add(file);
        btn.setAttribute('aria-pressed', String(this._chosen.has(file)));
        const action = this._el.querySelector('#gal-photos-remove');
        action.disabled = this._chosen.size === 0;
        action.textContent = this._chosen.size
            ? t('Take {photos} out of the gallery…', { photos: this._chosenText() })
            : t('Take out of the gallery…');
    }

    _chosenText() {
        return photosAndVideosText(this._chosen.size, [...this._chosen].filter(isVideoName).length);
    }

    // One decision about what is on screen: a dialog (ADR-0033).
    _confirm() {
        const host = this._row.channelHandler === 'rsync' ? this._pane._destinationAddress(this._pane._channelBySlug(this._row.channelSlug)) : null;
        const where = host?.isAddress
            ? t('Their copies are deleted here and on {host}, and the page is uploaded again.', { host: host.text })
            : t('Their copies are deleted from the output folder.');
        new Dialog({
            title: t('Take {photos} out of "{gallery}"?', { photos: this._chosenText(), gallery: galleryTitle(this._row) }),
            body: `<p>${escapeHtml(t('They leave the gallery\'s page and its download.'))} ${escapeHtml(where)} ${escapeHtml(t('The originals stay where they are.'))}</p>`,
            actions: [
                { label: t('Cancel'), value: null },
                { label: t('Take out'), kind: 'danger', onClick: (d) => { d.close(); this._remove(); } },
            ],
        }).open();
    }

    async _remove() {
        const note = this._el.querySelector('.gal-photos-note');
        const restore = Activity.button(this._el.querySelector('#gal-photos-remove'), t('Taking out…'));
        try {
            await takeOutOfGalleries([{ ...this._row, files: [...this._chosen] }]);
            this._pane._checks.delete(this._row.rowKey);
            this._pane.openGallery(this._row.channelSlug, this._row.postID);
        } catch (err) {
            restore();
            note.textContent = err.message;
        }
    }
}
