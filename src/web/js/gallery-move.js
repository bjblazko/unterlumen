// gallery-move.js — moving a share-link gallery to another destination that
// uploads to the same place, so the link already shared stays the same
// (feature doc 2026-09-23-move-gallery-to). The gallery's page in Galleries
// offers it; this is the dialog, the request and what the page says after.

const GalleryMoveAPI = {
    async plan(channelSlug, postID) {
        const r = await fetch(`/api/channels/${encodeURIComponent(channelSlug)}/galleries/${encodeURIComponent(postID)}/move`);
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    async move(channelSlug, postID, to) {
        const r = await fetch(`/api/channels/${encodeURIComponent(channelSlug)}/galleries/${encodeURIComponent(postID)}/move`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ to }),
        });
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
};

class GalleryMove {
    // pane: the Galleries place, whose gallery page is open.
    constructor(pane) {
        this._pane = pane;
    }

    // open asks where the gallery should go: the destinations it can move
    // to, and why not for the others.
    async open(row) {
        let plan;
        try {
            plan = await GalleryMoveAPI.plan(row.channelSlug, row.postID);
        } catch (err) {
            this._pane._showDetailError(t('Could not read where this gallery can move: ') + err.message);
            return;
        }
        const dlg = new Dialog({
            title: t('Move "{gallery}"', { gallery: galleryTitle(row) }),
            subtitle: t('From {destination}', { destination: this._pane._channelBySlug(row.channelSlug)?.name || row.channelName }),
            body: this._bodyHTML(row, plan),
            actions: [
                { label: t('Cancel'), value: null },
                { id: 'gal-move-confirm', label: t('Move'), kind: 'primary', disabled: true, onClick: (d) => this._move(d, row) },
            ],
        });
        const el = dlg.open();
        el.querySelectorAll('input[name="gal-move-to"]').forEach(input => input.addEventListener('change', () => {
            el.querySelector('#gal-move-confirm').disabled = false;
        }));
    }

    _bodyHTML(row, plan) {
        const choices = plan.targets.length === 0
            ? `<p>${t('There is no other destination.')}</p>`
            : `<div class="gal-move-choices">${plan.targets.map(tg => `
                <label class="dest-choice">
                    <input type="radio" name="gal-move-to" value="${escapeHtml(tg.slug)}" ${tg.reason ? 'disabled' : ''}>
                    <span><strong>${escapeHtml(tg.name)}</strong>${tg.reason ? `<span>${escapeHtml(t('Not possible: {reason}.', { reason: t(tg.reason) }))}</span>` : ''}</span>
                </label>`).join('')}</div>`;
        const drafts = plan.drafts > 0 ? ' ' + t('The photos waiting to be added go with it.') : '';
        return `
            <p>${row.url
                ? t('Its link stays {url}: the files are already where the other destination uploads. Nothing is uploaded or deleted on the host.', { url: `<span class="gal-detail-url">${escapeHtml(row.url)}</span>` })
                : t('Its folder keeps its name, {id}, which is its address wherever it is uploaded. Nothing is uploaded or deleted anywhere.', { id: `<span class="gal-detail-url">${escapeHtml(row.postID)}</span>` })}</p>
            ${choices}
            <p class="form-hint">${t('The gallery\'s folder moves, and the records of its {photos} name the new destination.', { photos: countText(plan.photos, 'photo') })}${drafts}</p>`;
    }

    async _move(dlg, row) {
        const to = dlg.el.querySelector('input[name="gal-move-to"]:checked')?.value;
        if (!to) return;
        const restore = Activity.button(dlg.el.querySelector('#gal-move-confirm'), t('Moving…'));
        try {
            const result = await GalleryMoveAPI.move(row.channelSlug, row.postID, to);
            dlg.close(result);
            this._pane._afterMove = { from: row.channelSlug, result };
            this._pane._checks.delete(row.rowKey);
            this._pane.openGallery(to, row.postID);
        } catch (err) {
            restore();
            dlg.setNote(t('Could not move it: {err}', { err: err.message }), 'error');
        }
    }

    // showAfter says, on the moved gallery's page: photos that could not be
    // reached from here, a destination left empty (the owner's to delete),
    // and whether the link still answers.
    showAfter(row, { from, result }) {
        const pane = this._pane;
        const source = pane._channelBySlug(from);
        const notes = [];
        if (result.photosNotReached > 0) {
            notes.push(escapeHtml(t('{photos} could not be reached from here; their sidecars still name {destination}.', { photos: countText(result.photosNotReached, 'photo'), destination: source?.name || from })));
        }
        if (result.sourceEmpty && source) {
            notes.push(`${escapeHtml(t('{destination} has no galleries left.', { destination: source.name }))} <a class="gal-move-source" href="#destinations">${escapeHtml(t('Open it to delete it'))}</a>`);
        }
        if (notes.length) {
            const el = document.createElement('p');
            el.className = 'gal-move-note';
            el.innerHTML = notes.join(' ');
            pane.container.querySelector('.gal-detail-main')?.prepend(el);
            el.querySelector('.gal-move-source')?.addEventListener('click', (e) => { e.preventDefault(); App.showDestination(from); });
        }
        pane._startReachabilityCheck([row], { force: true }).then(() => {
            if (pane._openRowKey === row.rowKey) pane._renderDetailState(row);
        });
    }
}
