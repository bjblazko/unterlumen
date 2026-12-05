// things-learned.js — what each library learned from the owner's removals
// (ADR-0066), in Statistics › Things: three × of one thing in one library
// make the model need to be surer of it in photos looked at from then on.
// Photos already tagged change only through a review, photo by photo.

const ThingsLearnedAPI = {
    async list() {
        return thingsJSON(await fetch('/api/library/things/learned'));
    },
    async undo(lib, thing) {
        const r = await fetch(`/api/library/${encodeURIComponent(lib)}/things/learned/${encodeURIComponent(thing)}`, { method: 'DELETE' });
        if (!r.ok) throw new Error(serverText(await r.text()));
    },
    async past(lib, thing) {
        return thingsJSON(await fetch(`/api/library/${encodeURIComponent(lib)}/things/learned/${encodeURIComponent(thing)}/past`));
    },
};

// renderThingsLearned draws the list into el; the shared filter's libraries
// narrow it, as they narrow every chart here.
async function renderThingsLearned(el) {
    Activity.in(el, t('Reading what was learned…'));
    let list;
    try {
        list = await ThingsLearnedAPI.list();
    } catch (err) {
        el.innerHTML = `<p class="things-learned-error">${escapeHtml(t('Could not read what was learned: {err}', { err: err.message }))}</p>`;
        return;
    }
    const libs = ScopeState.value.libraries;
    if (libs !== null) list = list.filter(x => libs.includes(x.library));
    el.innerHTML = list.length === 0
        ? `<p class="things-learned-empty">${t('Nothing learned yet. When you take a thing away from three photos of a library with ×, that library asks the model to be surer of it in the photos it looks at later.')}</p>`
        : `<ul class="things-learned">${list.map(thingsLearnedRowHTML).join('')}</ul>`;
    el.querySelectorAll('.things-learned-row').forEach((row, i) => wireThingsLearnedRow(row, list[i], () => renderThingsLearned(el)));
}

function thingsLearnedRowHTML(x) {
    return `
        <li class="things-learned-row">
            <span class="things-learned-what"><strong>${escapeHtml(ThingWords.name(x.thing))}</strong> · ${escapeHtml(x.libraryName)}</span>
            <span class="things-learned-why">${escapeHtml(t('Taken away from {photos}, so it needs more certainty in photos looked at from now on.', { photos: countText(x.removals, 'photo') }))}</span>
            <span class="things-learned-actions">
                <button type="button" class="btn btn-sm things-learned-review">${t('Review past photos…')}</button>
                <button type="button" class="btn btn-sm things-learned-undo">${t('Undo')}</button>
            </span>
            <span class="things-learned-note" role="status"></span>
        </li>`;
}

function wireThingsLearnedRow(row, x, redraw) {
    const note = row.querySelector('.things-learned-note');
    row.querySelector('.things-learned-undo').addEventListener('click', async (e) => {
        const restore = Activity.button(e.currentTarget, t('Undoing…'));
        try {
            await ThingsLearnedAPI.undo(x.library, x.thing);
            redraw();
        } catch (err) {
            restore();
            note.textContent = t('Could not undo it: {err}', { err: err.message });
        }
    });
    row.querySelector('.things-learned-review').addEventListener('click', async (e) => {
        const restore = Activity.button(e.currentTarget, t('Looking…'));
        let ids;
        try {
            ids = await ThingsLearnedAPI.past(x.library, x.thing);
        } catch (err) {
            note.textContent = t('Could not read the photos: {err}', { err: err.message });
            return;
        } finally {
            restore();
        }
        if (ids.length === 0) {
            note.textContent = t('No photo already tagged is below it.');
            return;
        }
        reviewPastThings(x, ids, redraw);
    });
}

// reviewPastThings asks, with every photo shown, whether the thing should
// go from them too. A click on a photo keeps it there.
function reviewPastThings(x, ids, redraw) {
    const name = ThingWords.name(x.thing);
    const keep = new Set();
    const body = document.createElement('div');
    body.innerHTML = `
        <p>${escapeHtml(t('The model was no surer of {thing} in these photos than in those you took it from. Take it from them too? Click a photo to keep {thing} there. Their sidecars are changed, which the other installation sees too.', { thing: name }))}</p>
        <div class="things-review-grid">${ids.map(id => `
            <button type="button" class="things-review-photo" data-id="${escapeHtml(id)}" aria-pressed="true" title="${escapeHtml(t('Take it away'))}">
                <img src="${escapeHtml(LibraryAPI.thumbURL(x.library, id))}" alt="" loading="lazy">
            </button>`).join('')}</div>`;
    const confirmLabel = () => t('Take it from {photos}', { photos: countText(ids.length - keep.size, 'photo') });
    const dlg = new Dialog({
        title: t('Review {thing} in {library}', { thing: name, library: x.libraryName }),
        size: 'lg',
        body,
        actions: [
            { label: t('Cancel'), value: null },
            { id: 'things-review-confirm', label: confirmLabel(), kind: 'danger', onClick: (d) => {
                d.close();
                takeThingFrom(x, ids.filter(id => !keep.has(id)), redraw);
            } },
        ],
    });
    const el = dlg.open();
    el.querySelectorAll('.things-review-photo').forEach(btn => btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        if (keep.has(id)) keep.delete(id); else keep.add(id);
        btn.setAttribute('aria-pressed', String(!keep.has(id)));
        btn.title = keep.has(id) ? t('Kept') : t('Take it away');
        const confirm = el.querySelector('#things-review-confirm');
        confirm.textContent = confirmLabel();
        confirm.disabled = keep.size === ids.length;
    }));
}

// takeThingFrom removes the thing photo by photo, each one's sidecar first,
// as the info panel's × does, in the progress dialog many files go through.
function takeThingFrom(x, ids, redraw) {
    if (ids.length === 0) return;
    new ProgressDialog().open(ids, {
        title: t('Taking {thing} away', { thing: ThingWords.name(x.thing) }),
        done: t('Taken away'),
        action: async (id) => {
            await ThingsAPI.remove(x.library, id, x.thing);
            return {};
        },
        onComplete: redraw,
    });
}
