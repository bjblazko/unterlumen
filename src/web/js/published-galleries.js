// published-galleries.js — the Galleries place: every gallery across every
// destination, grouped by destination, plus one gallery's detail view.
//
// Vocabulary (ADR-0029): a channel is a "destination" and an album is a
// "gallery" in everything a person reads. The backend names (channel,
// galleryExport, siteExport, drafts.json) are unchanged, so this file still
// talks to /api/channels/….

/* --- PublishedGalleryAPI --- */

const PublishedGalleryAPI = {
    async list() {
        const r = await fetch('/api/channels/galleries');
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    async rename(channelSlug, postID, title, unlisted) {
        const body = { title };
        if (unlisted !== undefined) body.unlisted = unlisted;
        const r = await fetch(`/api/channels/${encodeURIComponent(channelSlug)}/galleries/${encodeURIComponent(postID)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    async remove(channelSlug, postID, deleteRemote) {
        const r = await fetch(`/api/channels/${encodeURIComponent(channelSlug)}/galleries/${encodeURIComponent(postID)}`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ deleteRemote: !!deleteRemote }),
        });
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    async movePlan(channelSlug, postID) {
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
    async checkReachability(targets, onResult) {
        const r = await fetch('/api/channels/galleries/reachability', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ targets }),
        });
        if (!r.ok) throw new Error(serverText(await r.text()));

        await readEventStream(r, (evt) => {
            if (!evt.complete) onResult(evt);
        });
    },
};

/* --- Gallery state (ADR-0029) ---
 *
 * States are adjectives, actions are verbs. The backend's `status` field only
 * ever says "draft", "generated" or "live-pending" — it knows what exists on
 * disk, never whether the result is reachable. Reachability is a separate
 * check result layered *on top of* a state, not a state of its own: a gallery
 * can be "Changes not online" and unreachable at the same time.
 *
 * `generatedAt` and `deployedAt` are per gallery. Both are absent for
 * galleries built before they were recorded, and absent means "not recorded",
 * never "never" — an old gallery is not accused of having failed to upload.
 */

// A recorded timestamp, or null. Go's omitempty does nothing for a
// time.Time, so an unrecorded time arrives as "0001-01-01T00:00:00Z" rather
// than as an absent field — and must not be read as "this never happened".
function recordedTime(value) {
    if (!value) return null;
    const d = new Date(value);
    return isNaN(d) || d.getUTCFullYear() <= 1970 ? null : d;
}

// The name a gallery goes by. A post of a files destination may have none —
// a single photo posted on its own — and is named by its day instead.
function galleryTitle(g) {
    if (g.title) return g.title;
    if (g.status !== 'draft' && g.publishedAt) {
        return t('Post of ') + formatDay(g.publishedAt);
    }
    return '(untitled)';
}

// A files destination (Instagram, say) keeps no pages and no list: its
// galleries are its posts, known from the photos' records (ADR-0029).
function isFilesDestination(channel) {
    return !!channel && !channel.galleryExport && !channel.siteExport;
}

// A gallery is published or not; where it needs something, a note says
// what (ADR-0029). key tells the states apart for what can be done next;
// label is what the owner reads, note what follows it, warn whether the
// note needs attention.
function galleryState(row, channel) {
    const published = t('Published {publishedAt}', { publishedAt: formatDay(row.publishedAt) });
    if (row.status === 'draft') return { key: 'draft', label: t('Not published'), published: false };
    if (row.status === 'live-pending') {
        return { key: 'pending', label: published, published: true, note: `${row.pendingCount} waiting` };
    }

    // A files destination builds no pages and has nowhere to upload to: the
    // files are ready in a folder, and posting them is the user's own job.
    const buildsPages = !!(row.galleryExport || channel?.siteExport);
    if (!buildsPages) return { key: 'exported', label: published, published: true };

    // Built after the last upload — or never uploaded at all. Only decidable
    // for galleries built since these timestamps were recorded; for older
    // ones the absence of a timestamp means "not recorded", not "never".
    const generated = recordedTime(row.generatedAt);
    const deployed = recordedTime(row.deployedAt);
    if (generated && (!deployed || deployed < generated)) {
        return { key: 'built', label: deployed ? t('Published {day}', { day: formatDay(deployed) }) : t('Not published'), published: !!deployed, note: t('built, upload missing'), warn: true };
    }
    if (!row.url) return { key: 'built', label: published, published: true, note: t('no address set') };
    return { key: 'online', label: published, published: true };
}

// stateWords is the state as one line of text, where there is no room for
// its marks (the gallery list of Add to gallery).
function stateWords(state) {
    return state.note ? `${state.label}, ${state.note}` : state.label;
}

// The one thing worth doing to this gallery right now, if there is one.
function galleryAction(row, check, channel) {
    const state = galleryState(row, channel);
    if (state.key === 'draft') return { act: 'publish', label: t('Publish') };
    if (state.key === 'pending') {
        return { act: 'publish', label: t('Publish {changes}', { changes: countText(row.pendingCount, 'change') }) };
    }
    if (state.key === 'built' && channel?.handler) return { act: 'publish', label: t('Retry upload') };
    if (state.key === 'exported') return { act: 'reveal', label: t('Show in Finder') };
    if (check && check.reachable === false) return { act: 'recheck', label: t('Check again') };
    return null;
}

function formatTime(date) {
    return formatDateTime(date).slice(11, 16);
}

/* --- GalleriesPane --- */

// galleryStateLine is the sentence under a gallery's title that says where
// it stands.
function galleryStateLine(row, ch, state, check) {
    const published = formatDay(row.publishedAt);
    switch (state.key) {
        case 'draft': return draftLine(ch);
        case 'pending': return pendingLine(row, ch, published);
        case 'exported':
            return t('Exported {day} as {files}. This destination has no upload configured, so putting them anywhere is up to you.', { day: published, files: countText(row.photoCount, 'file') });
        case 'built': return builtLine(row, ch);
    }
    if (check && check.reachable === false) {
        return t('Published {published}. The address did not answer at {at}.', { published, at: formatTime(check.at) });
    }
    return t('Published {published}.', { published });
}

function draftLine(ch) {
    return ch && !ch.galleryExport && !ch.siteExport
        ? t('Never exported. Publishing puts the image files in this destination\'s folder, sized for it; posting them is up to you.')
        : t('Never published. Publishing exports the photos, builds the page and — where an upload is set up — uploads it.');
}

// Changes wait: photos still to export for a files destination, changes
// not yet online for the others.
function pendingLine(row, ch, day) {
    const n = row.pendingCount;
    if (isFilesDestination(ch)) {
        return n === 1 ? t('Exported {day}. 1 more photo waits to be exported.', { day })
            : t('Exported {day}. {n} more photos wait to be exported.', { day, n: formatCount(n) });
    }
    return n === 1 ? t('Online since {day}. 1 change is not online yet.', { day })
        : t('Online since {day}. {n} changes are not online yet.', { day, n: formatCount(n) });
}

// Built, but not online: not uploaded since, or nowhere to upload to.
function builtLine(row, ch) {
    const day = recordedTime(row.generatedAt) ? formatDay(recordedTime(row.generatedAt)) : '';
    if (ch?.handler) {
        return day ? t('Built on {day}, and not uploaded since. Publishing again uploads it.', { day })
            : t('Built, and not uploaded since. Publishing again uploads it.');
    }
    return day ? t('Built on {day}. This destination has no upload configured, so the files only exist in the local output folder.', { day })
        : t('Built. This destination has no upload configured, so the files only exist in the local output folder.');
}

class GalleriesPane {
    constructor(container) {
        this.container = container;
        this._rendered = false;
        this._filterChannel = null;
        this._openRowKey = null;
        // rowKey → { reachable, error, at }. Kept for the life of the pane, so
        // switching places does not re-probe every address (ADR-0029).
        this._checks = new Map();
    }

    setFilterChannel(channelSlug) {
        this._filterChannel = channelSlug || null;
    }

    // Opens one gallery's page once the galleries are read; the list, if the
    // gallery is gone.
    openGallery(channelSlug, postID) {
        this._openPost = { channelSlug, postID };
        this._load();
    }

    render() {
        this._rendered = true;
        this._load();
    }

    async _load() {
        this.container.innerHTML = '<div class="gal-pane"></div>';
        Activity.in(this.container.firstChild, t('Reading the galleries…'), { area: true });
        let rows, channels;
        try {
            [rows, channels] = await Promise.all([PublishedGalleryAPI.list(), ChannelAPI.list()]);
        } catch (err) {
            this.container.innerHTML = `<div class="gal-pane"><div class="gal-error">${t('Could not load galleries: {error}', { error: escapeHtml(err.message) })}</div></div>`;
            return;
        }
        this._rows = rows;
        this._channels = channels;
        if (this._openPost) {
            const { channelSlug, postID } = this._openPost;
            this._openPost = null;
            this._openRowKey = rows.find(r => r.channelSlug === channelSlug && r.postID === postID)?.rowKey || null;
        }
        if (this._openRowKey && this._findRow(this._openRowKey)) this._renderDetail();
        else { this._openRowKey = null; this._renderList(); }
    }

    _findRow(rowKey) {
        return (this._rows || []).find(r => r.rowKey === rowKey);
    }

    _channelBySlug(slug) {
        return (this._channels || []).find(c => c.slug === slug);
    }

    // Share links / Website / Files — what the destination is, in one word.
    _destinationType(ch) {
        if (!ch) return '';
        if (ch.siteExport) return t('Website');
        if (ch.galleryExport) return t('Share links');
        return t('Files');
    }

    // Returns { text, isAddress } — "no address configured" is a sentence,
    // not a path, and must not be set in the data voice.
    _destinationAddress(ch) {
        const base = ch ? _deployBaseURL(ch) : null;
        if (base) return { text: base.url.replace(/^https?:\/\//, '') + (base.guessed ? ' (guessed)' : ''), isAddress: true };
        if (ch?.outputPath) return { text: ch.outputPath, isAddress: true };
        return { text: t('no address configured'), isAddress: false };
    }

    /* --- List --- */

    _renderList() {
        const filtered = this._filterChannel
            ? this._rows.filter(r => r.channelSlug === this._filterChannel)
            : this._rows;
        this.container.innerHTML = `
            <div class="gal-pane">
                ${this._listHeaderHTML(filtered)}
                <div class="gal-body">${filtered.length === 0 ? this._emptyListHTML() : this._groupsHTML(filtered)}</div>
            </div>`;
        this._wireList();
        this._startReachabilityCheck(filtered);
    }

    _listHeaderHTML(filtered) {
        const todo = filtered.filter(r => galleryAction(r, this._checks.get(r.rowKey), this._channelBySlug(r.channelSlug))?.act === 'publish').length;
        const shown = this._filterChannel && escapeHtml(this._channelBySlug(this._filterChannel)?.name || this._filterChannel);
        return placeHeaderHTML({
            title: t('Galleries'),
            meta: countHTML(filtered.length, 'gallery', 'galleries') + (todo ? ' · ' + t('{n} to publish', { n: formatCount(todo) }) : ''),
            actions: shown
                ? `<span class="gal-filter" id="gal-filter">${t('Showing {destination}', { destination: shown })}</span>
                   <button class="btn btn-sm gal-clear-filter">${t('Show all destinations')}</button>`
                : '',
            lede: placeLede(t('A gallery is a set of photos collected from libraries and published together to a {destination}.', { destination: placeLink('destinations', 'destinations', t('destination')) })),
        });
    }

    _emptyListHTML() {
        return `<p class="gal-empty">${this._filterChannel
            ? t('Nothing has been collected for this destination yet.')
            : t('No galleries yet. Select photos in a {library} and choose Add to gallery… to collect the first one.', { library: placeLink('library', 'libraries', t('library')) })}</p>`;
    }

    // The galleries grouped by destination, in the order they come.
    _groupsHTML(rows) {
        const bySlug = new Map();
        for (const row of rows) {
            if (!bySlug.has(row.channelSlug)) bySlug.set(row.channelSlug, []);
            bySlug.get(row.channelSlug).push(row);
        }
        return [...bySlug.entries()].map(([slug, groupRows]) => {
            const ch = this._channelBySlug(slug);
            const name = ch?.name || groupRows[0].channelName;
            return `
                <section class="gal-group" aria-label="${escapeHtml(name)}">
                    <div class="gal-group-head">
                        <h2 class="gal-group-name">${escapeHtml(name)}</h2>
                        <span class="gal-group-meta">${this._groupMetaHTML(ch, name)}</span>
                        <span class="gal-group-spacer"></span>
                        <button class="btn btn-sm gal-dest-settings" data-slug="${escapeHtml(slug)}">${t('Destination settings')}</button>
                    </div>
                    ${groupRows.map(r => this._rowHTML(r)).join('')}
                </section>`;
        }).join('');
    }

    // Where a destination's galleries go, with its type only where the name
    // does not say it already.
    _groupMetaHTML(ch, name) {
        const type = this._destinationType(ch);
        const addr = this._destinationAddress(ch);
        const where = addr.isAddress ? `<span class="gal-group-addr">${escapeHtml(addr.text)}</span>` : escapeHtml(addr.text);
        return type && type.toLowerCase() !== name.toLowerCase() ? `${escapeHtml(type)} · ${where}` : where;
    }

    _wireList() {
        this.container.querySelector('.gal-clear-filter')?.addEventListener('click', () => {
            this.setFilterChannel(null);
            this._renderList();
        });
        for (const btn of this.container.querySelectorAll('.gal-dest-settings')) {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                App.showDestination(btn.dataset.slug);
            });
        }
        const open = (el) => { this._openRowKey = el.dataset.rowkey; this._renderDetail(); };
        for (const el of this.container.querySelectorAll('.gal-row')) {
            el.addEventListener('click', (e) => { if (!e.target.closest('.gal-row-action')) open(el); });
            el.addEventListener('keydown', (e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                open(el);
            });
        }
        for (const btn of this.container.querySelectorAll('.gal-row-action')) {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this._runAction(btn.dataset.act, btn.dataset.rowkey);
            });
        }
    }

    _rowHTML(row) {
        const channel = this._channelBySlug(row.channelSlug);
        const state = galleryState(row, channel);
        const check = this._checks.get(row.rowKey);
        const action = galleryAction(row, check, channel);
        const sub = state.key === 'draft'
            ? `${row.pendingCount} photo${row.pendingCount !== 1 ? 's' : ''} collected`
            : state.key === 'pending'
                ? `${row.photoCount} online · ${row.pendingCount} added since ${formatDay(row.publishedAt)}`
                : `${row.photoCount} photo${row.photoCount !== 1 ? 's' : ''} · ${formatDay(row.publishedAt)}`;
        return `
            <div class="gal-row" role="link" tabindex="0" data-rowkey="${escapeHtml(row.rowKey)}" data-postid="${escapeHtml(row.postID || '')}">
                <span class="gal-row-main">
                    <span class="gal-row-title">${escapeHtml(galleryTitle(row))}</span>
                    <span class="gal-row-sub">${escapeHtml(sub)}${row.unlisted && row.galleryExport ? ' · hidden from search' : ''}</span>
                </span>
                <span class="gal-row-state">${this._stateHTML(row, state)}</span>
                <span class="gal-row-actions">
                    ${action ? `<button class="btn btn-sm gal-row-action" data-act="${action.act}" data-rowkey="${escapeHtml(row.rowKey)}">${escapeHtml(action.label)}</button>` : ''}
                </span>
            </div>`;
    }

    // "Online" means uploaded and answering. When the last check found
    // nothing at the address, saying both would be two answers to one
    // question, so the check result replaces the claim; in every other state
    // it is shown beside it, because a gallery can be "Changes not online"
    // and unreachable at the same time.
    _stateHTML(row, state) {
        const check = this._checks.get(row.rowKey);
        const unreachable = check && check.reachable === false;
        const pill = (unreachable && state.key === 'online')
            ? ''
            : `<span class="gal-state gal-state--${state.published ? 'published' : 'draft'}">${escapeHtml(state.label)}</span>${state.note ? `<span class="gal-state-note${state.warn ? ' gal-state-note--warn' : ''}">${escapeHtml(state.note)}</span>` : ''}`;
        return pill + this._checkHTML(row);
    }

    // The link check is a result about the state, never a state of its own.
    _checkHTML(row) {
        const state = galleryState(row, this._channelBySlug(row.channelSlug)).key;
        if (state === 'draft' || state === 'exported' || !row.url) return '';
        const check = this._checks.get(row.rowKey);
        if (!check) return '<span class="gal-check">' + t('Checking the link…') + '</span>';
        const at = formatTime(check.at);
        if (check.reachable) return `<span class="gal-check">${t('Link answered at {at}', { at: escapeHtml(at) })}</span>`;
        return `<span class="gal-check gal-check--down" title="${escapeHtml(check.error || '')}">${t('Not reachable · {at}', { at: escapeHtml(at) })}</span>`;
    }

    async _runAction(act, rowKey) {
        const row = this._findRow(rowKey);
        if (!row) return;
        if (act === 'publish') {
            await new PublishDialog().open(row);
            this._checks.delete(rowKey);
            this._load();
            return;
        }
        if (act === 'reveal') {
            ChannelAPI.reveal(row.channelSlug);
            return;
        }
        if (act === 'recheck') {
            this._checks.delete(rowKey);
            this._updateRowCheck(rowKey);
            this._startReachabilityCheck([row], { force: true });
        }
    }

    /* --- Reachability --- */

    async _startReachabilityCheck(rows, { force = false } = {}) {
        // A draft has no gallery on its address yet, so probing it would say
        // nothing. Already-checked rows keep their cached result until the
        // user asks again or a publish invalidates it.
        const targets = rows
            .filter(r => r.status !== 'draft' && r.url && (force || !this._checks.has(r.rowKey)))
            .map(r => ({ channelSlug: r.channelSlug, postID: r.postID, rowKey: r.rowKey, url: r.url }));
        if (targets.length === 0) return;

        try {
            await PublishedGalleryAPI.checkReachability(targets, (evt) => {
                // The event's `reachable` is omitempty on the Go side, so a
                // failed check arrives as an absent field, not as false.
                this._checks.set(evt.rowKey, { reachable: !!evt.reachable, error: evt.error, at: new Date() });
                this._updateRowCheck(evt.rowKey);
            });
        } catch { /* rows keep saying the check is running, which is the truth */ }
    }

    _updateRowCheck(rowKey) {
        const row = this._findRow(rowKey);
        const rowEl = this.container.querySelector(`.gal-row[data-rowkey="${CSS.escape(rowKey)}"]`);
        if (!row || !rowEl) return;
        const channel = this._channelBySlug(row.channelSlug);
        const state = galleryState(row, channel);
        rowEl.querySelector('.gal-row-state').innerHTML = this._stateHTML(row, state);
        const action = galleryAction(row, this._checks.get(rowKey), channel);
        rowEl.querySelector('.gal-row-actions').innerHTML = action
            ? `<button class="btn btn-sm gal-row-action" data-act="${action.act}" data-rowkey="${escapeHtml(rowKey)}">${escapeHtml(action.label)}</button>`
            : '';
        const btn = rowEl.querySelector('.gal-row-action');
        if (btn) btn.addEventListener('click', (e) => { e.stopPropagation(); this._runAction(btn.dataset.act, rowKey); });
    }

    /* --- Detail --- */

    async _renderDetail() {
        const row = this._findRow(this._openRowKey);
        if (!row) { this._renderList(); return; }
        const ch = this._channelBySlug(row.channelSlug);
        const state = galleryState(row, ch);
        const check = this._checks.get(row.rowKey);
        const canEditVisibility = !!row.galleryExport;
        this.container.innerHTML = `
            <div class="gal-pane gal-detail">
                ${this._detailHeaderHTML(row, state)}
                <div class="gal-detail-body">
                    <div class="gal-detail-main">
                        <div class="gal-detail-title-row">${this._stateHTML(row, state)}</div>
                        <p class="gal-detail-state-line">${escapeHtml(galleryStateLine(row, ch, state, check))}</p>
                        ${this._detailActionHTML(row, galleryAction(row, check, ch))}
                        <section class="gal-pending" id="gal-pending"></section>
                    </div>
${this._detailPanelHTML(row, ch, state, canEditVisibility)}
                </div>
            </div>`;
        this._wireDetail(row);
        this._wireTitleSave(row);
        this._wireVisibility(row, canEditVisibility);
        this._renderDangerZone(row, state);
        this._renderPendingPhotos(row);
        this.container.querySelector('#gal-move')?.addEventListener('click', () => this._openMove(row));
        if (this._afterMove) this._showAfterMove(row);
    }

    /* --- Moving to another destination --- */

    // A share-link gallery moves to a destination that uploads to the same
    // place, which keeps its address; the others are listed with the reason.
    async _openMove(row) {
        let plan;
        try {
            plan = await PublishedGalleryAPI.movePlan(row.channelSlug, row.postID);
        } catch (err) {
            this._showDetailError(t('Could not read where this gallery can move: ') + err.message);
            return;
        }
        const dlg = new Dialog({
            title: t('Move "{gallery}"', { gallery: galleryTitle(row) }),
            subtitle: t('From {destination}', { destination: this._channelBySlug(row.channelSlug)?.name || row.channelName }),
            body: this._moveBodyHTML(row, plan),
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

    _moveBodyHTML(row, plan) {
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
        const btn = dlg.el.querySelector('#gal-move-confirm');
        const restore = Activity.button(btn, t('Moving…'));
        try {
            const result = await PublishedGalleryAPI.move(row.channelSlug, row.postID, to);
            dlg.close(result);
            this._afterMove = { from: row.channelSlug, result };
            this._checks.delete(row.rowKey);
            this.openGallery(to, row.postID);
        } catch (err) {
            restore();
            dlg.setNote(t('Could not move it: {err}', { err: err.message }), 'error');
        }
    }

    // After a move: whether the link still answers, photos that could not be
    // reached from here, and a destination left empty, which is the owner's
    // to delete.
    _showAfterMove(row) {
        const { from, result } = this._afterMove;
        this._afterMove = null;
        const source = this._channelBySlug(from);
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
            this.container.querySelector('.gal-detail-main')?.prepend(el);
            el.querySelector('.gal-move-source')?.addEventListener('click', (e) => { e.preventDefault(); App.showDestination(from); });
        }
        this._startReachabilityCheck([row], { force: true }).then(() => {
            if (this._openRowKey === row.rowKey) this._renderDetailState(row);
        });
    }

    // The state line again, once a check has answered.
    _renderDetailState(row) {
        const line = this.container.querySelector('.gal-detail-state-line');
        if (!line) return;
        const ch = this._channelBySlug(row.channelSlug);
        line.textContent = galleryStateLine(row, ch, galleryState(row, ch), this._checks.get(row.rowKey));
    }

    // The way back and the gallery's name; its photos and its page, once it
    // has been published.
    _detailHeaderHTML(row, state) {
        const published = state.key !== 'draft';
        return placeHeaderHTML({
            title: `<nav class="gal-crumbs" aria-label="${t('Breadcrumb')}"><button class="link-btn gal-back">${t('Galleries')}</button><span class="gal-crumb-sep">/</span><span class="gal-crumb-here">${escapeHtml(galleryTitle(row))}</span></nav>`,
            actions: `${published ? '<a class="btn btn-sm" id="gal-show-photos" href="#libraries">' + t('Show photos') + '</a>' : ''}
                ${row.url && published ? `<a class="btn btn-sm" href="${escapeHtml(row.url)}" target="_blank" rel="noopener">${t('Open in browser')}</a>` : ''}`,
        });
    }

    _wireDetail(row) {
        this.container.querySelector('.gal-back').addEventListener('click', () => {
            this._openRowKey = null;
            this._renderList();
        });
        const primary = this.container.querySelector('.gal-detail-primary .gal-row-action');
        if (primary) primary.addEventListener('click', () => this._runAction(primary.dataset.act, row.rowKey));
        showPhotosLink(this.container.querySelector('#gal-show-photos'), {
            gallery: { id: `${row.channelSlug}:${row.postID}`, title: galleryTitle(row) },
        });
        this.container.querySelector('.gal-dest-link').addEventListener('click', (e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            App.showDestination(row.channelSlug);
        });
    }

    // The main action under the status line: recheck (with Publish again next
    // to it), the one action a gallery asks for, or a quiet Publish again.
    _detailActionHTML(row, action) {
        return action && action.act === 'recheck'
                            // An address that does not answer may just never have been
                            // uploaded, and checking again would only repeat the news.
                            ? `<div class="gal-detail-primary">
                                   <div class="gal-detail-primary-row">
                                       <button class="btn gal-row-action" data-act="recheck" data-rowkey="${escapeHtml(row.rowKey)}">${escapeHtml(action.label)}</button>
                                       <button class="btn gal-row-action" data-act="publish" data-rowkey="${escapeHtml(row.rowKey)}">${t('Publish again')}</button>
                                   </div>
                                   <span class="form-hint">${t('Publishing again rebuilds this gallery and uploads it, where an upload is set up.')}</span>
                               </div>`
                            : action
                            ? `<div class="gal-detail-primary"><button class="btn${action.act === 'publish' ? ' btn-accent' : ''} gal-row-action" data-act="${action.act}" data-rowkey="${escapeHtml(row.rowKey)}">${escapeHtml(action.label)}</button></div>`
                            : `<div class="gal-detail-primary">
                                   <button class="btn btn-sm gal-row-action" data-act="publish" data-rowkey="${escapeHtml(row.rowKey)}">${t('Publish again')}</button>
                                   <span class="form-hint">${t('Nothing is waiting. Publishing again rebuilds this gallery — needed only after a theme or format change.')}</span>
                               </div>`;
    }

    // The settings beside the gallery: title, date, visibility, address and
    // destination.
    _detailPanelHTML(row, ch, state, canEditVisibility) {
        return `                    <aside class="gal-detail-panel" aria-label="${t('Gallery settings')}">
                        <div class="form-field">
                            <span class="form-label">${t('Destination')}</span>
                            <span class="gal-detail-value"><a class="gal-dest-link" href="#destinations" data-slug="${escapeHtml(row.channelSlug)}">${escapeHtml(ch?.name || row.channelName)}</a>${ch ? ` · ${escapeHtml(this._destinationType(ch))}` : ''}</span>
                            <span class="form-hint">${t('Where this gallery goes when you publish it, and how its files are made.')}</span>
                        </div>
                        ${isFilesDestination(ch) && state.key !== 'draft' ? `
                        <div class="form-field">
                            <span class="form-label">${t('Date')}</span>
                            <span class="gal-detail-value">${escapeHtml(formatDay(row.publishedAt))}</span>
                            <span class="form-hint">${t('A post\'s files are in this destination\'s folder; its title and date are kept in its photos\' sidecars, so they cannot be changed here.')}</span>
                        </div>` : this._pageFieldsHTML(row, state, canEditVisibility)}
                        <dl class="gal-detail-kv">
                            <dt>${t('Destination')}</dt><dd>${escapeHtml(ch?.name || row.channelName)}</dd>
                            <dt>${t('Type')}</dt><dd>${escapeHtml(this._destinationType(ch))}</dd>
                        </dl>
                        ${row.galleryExport && !ch?.siteExport && state.key !== 'draft' ? `
                        <div class="form-field">
                            <span class="form-label">${t('Move')}</span>
                            <button class="btn btn-sm gal-move-btn" id="gal-move">${t('Move to another destination…')}</button>
                            <span class="form-hint">${t('To a destination that uploads to the same place, so the shared link stays the same.')}</span>
                        </div>` : ''}
                        <div class="gal-detail-danger" id="gal-danger"></div>
                    </aside>`;
    }

    // Title, date, visibility and address: what a gallery with pages has.
    _pageFieldsHTML(row, state, canEditVisibility) {
        return `
                        <div class="form-field">
                            <label class="form-label" for="gal-title-input">${t('Title')}</label>
                            <div class="gal-title-edit">
                                <input class="form-input" id="gal-title-input" value="${escapeHtml(row.title || '')}" ${state.key === 'draft' ? 'disabled' : ''}>
                                <button class="btn btn-sm" id="gal-title-save" ${state.key === 'draft' ? 'disabled' : ''}>${t('Save')}</button>
                            </div>
                            ${state.key === 'draft' ? '<span class="form-hint">' + t('The title is set when you publish this gallery for the first time.') + '</span>' : ''}
                        </div>
                        <div class="form-field">
                            <span class="form-label">${t('Date shown on the gallery')}</span>
                            <span class="gal-detail-value">${state.key === 'draft' ? 'Set on first publish' : escapeHtml(formatDay(row.publishedAt))}</span>
                            <span class="form-hint">${t('Stays as it is when you publish changes.')}</span>
                        </div>
                        <div class="form-field">
                            <span class="form-label">${t('Search engines')}</span>
                            <div id="gal-visibility"></div>
                            <span class="form-hint">${canEditVisibility
                                ? t('Hidden adds a noindex tag. The link itself stays unguessable either way.')
                                : t('Website albums are listed on the site\'s index and in its sitemap. Set when the album was created.')}</span>
                        </div>
                        <div class="form-field">
                            <span class="form-label">${t('Address')}</span>
                            <span class="gal-detail-value${row.url ? ' gal-detail-url' : ''}">${row.url ? escapeHtml(row.url) : t('No address configured')}</span>
                            ${row.urlGuessed ? '<span class="form-hint">' + t('Guessed from the upload host, not configured.') + '</span>' : ''}
                        </div>`;
    }

    _wireTitleSave(row) {
        const input = this.container.querySelector('#gal-title-input');
        const btn = this.container.querySelector('#gal-title-save');
        if (!btn || btn.disabled) return;
        btn.addEventListener('click', async () => {
            const title = input.value.trim();
            if (!title) { this._showDetailError(t('The title must not be empty.')); return; }
            // Renaming rebuilds the gallery and its site, which takes a moment.
            const restore = Activity.button(btn, t('Saving…'));
            try {
                await PublishedGalleryAPI.rename(row.channelSlug, row.postID, title);
                await this._load();
            } catch (err) {
                restore();
                this._showDetailError(t('Could not save the title: ') + err.message);
            }
        });
    }

    _wireVisibility(row, canEdit) {
        const wrap = this.container.querySelector('#gal-visibility');
        if (!canEdit || !wrap) return;
        // Three visible labels, as every toggle carries (ADR-0019).
        const toggle = Toggle.create(wrap, {
            initial: !!row.unlisted,
            labelOn: t('Hidden'),
            labelOff: t('Allowed'),
            onChange: async (on) => {
                try {
                    await PublishedGalleryAPI.rename(row.channelSlug, row.postID, row.title, on);
                    row.unlisted = on;
                } catch (err) {
                    toggle.setState(!on);
                    this._showDetailError(t('Could not change the visibility: ') + err.message);
                }
            },
        });
    }

    // Destructive actions confirm in place, naming what goes and what stays.
    _renderDangerZone(row, state) {
        const wrap = this.container.querySelector('#gal-danger');
        const isDraft = state.key === 'draft';
        if (!isDraft && isFilesDestination(this._channelBySlug(row.channelSlug))) {
            wrap.innerHTML = ''; // a post's files are the user's; nothing here to unpublish
            return;
        }
        wrap.innerHTML = `<button class="btn btn-sm btn-danger" id="gal-remove">${isDraft ? t('Discard draft…') : t('Unpublish…')}</button>`;
        wrap.querySelector('#gal-remove').addEventListener('click', () => {
            wrap.innerHTML = this._removalQuestionHTML(row, isDraft);
            wrap.querySelector('#gal-remove-cancel').addEventListener('click', () => this._renderDangerZone(row, state));
            wrap.querySelector('#gal-remove-confirm').addEventListener('click', () => this._remove(wrap, row, isDraft));
        });
    }

    _removalQuestionHTML(row, isDraft) {
        const question = !isDraft
            ? t('Unpublish "{row}"? This removes the built gallery from the local output. The photos stay in your libraries.', { row: escapeHtml(galleryTitle(row)) })
            : row.pendingCount === 1 ? t('Discard this draft? The 1 collected photo stays in your library.')
            : t('Discard this draft? The {n} collected photos stay in your library.', { n: formatCount(row.pendingCount) });
        const canDeleteRemote = !isDraft && row.channelHandler === 'rsync';
        return `
            <p class="gal-danger-question">${question}</p>
            ${canDeleteRemote ? `<label class="gal-danger-remote"><input type="checkbox" id="gal-remove-remote"> ${t('Also delete it on the remote host over SSH')}</label>` : ''}
            <div class="gal-danger-actions">
                <button class="btn btn-sm" id="gal-remove-cancel">${t('Keep it')}</button>
                <button class="btn btn-sm btn-danger" id="gal-remove-confirm">${isDraft ? t('Discard draft') : t('Unpublish')}</button>
            </div>
            <div class="gal-danger-status" id="gal-danger-status" role="status" aria-live="polite"></div>
            <div class="gal-detail-error" id="gal-danger-error" hidden></div>`;
    }

    // Removing takes a moment (the photos' sidecars are cleaned, and the
    // remote copy is deleted over SSH): it says so, and locks the controls so
    // it cannot be started twice.
    async _remove(wrap, row, isDraft) {
        const errEl = wrap.querySelector('#gal-danger-error');
        const controls = wrap.querySelectorAll('button, input');
        const setBusy = (text) => {
            controls.forEach(c => { c.disabled = !!text; });
            wrap.querySelector('#gal-danger-status').textContent = text;
        };
        const fail = (text) => { setBusy(''); errEl.textContent = text; errEl.hidden = false; };
        const deleteRemote = !!wrap.querySelector('#gal-remove-remote')?.checked;
        errEl.hidden = true;
        setBusy(isDraft ? t('Discarding the draft…')
            : deleteRemote ? t('Unpublishing and deleting on the remote host…') : t('Unpublishing…'));
        try {
            if (isDraft) {
                await ChannelAPI.deleteDraft(row.channelSlug, row.draftID);
            } else {
                const result = await PublishedGalleryAPI.remove(row.channelSlug, row.postID, deleteRemote);
                if (result.remoteDeleteError) {
                    fail(t('Removed locally, but the remote copy is still there: ') + result.remoteDeleteError);
                    return;
                }
            }
            this._openRowKey = null;
            this._checks.delete(row.rowKey);
            await this._load();
        } catch (err) {
            fail(t('Could not remove it: ') + err.message);
        }
    }

    // What will go online with the next publish, and what is already there.
    async _renderPendingPhotos(row) {
        const wrap = this.container.querySelector('#gal-pending');
        if (!row.draftID || row.pendingCount === 0) {
            wrap.innerHTML = '';
            return;
        }
        Activity.in(wrap, t('Reading the collected photos…'));
        let draft = null;
        try {
            const drafts = await ChannelAPI.listDrafts(row.channelSlug);
            draft = drafts.find(d => d.id === row.draftID) || null;
        } catch (err) {
            wrap.innerHTML = `<div class="gal-error">${t('Could not load the collected photos: {error}', { error: escapeHtml(err.message) })}</div>`;
            return;
        }
        wrap.innerHTML = this._pendingHTML(row, draft?.photos || []);
        for (const btn of wrap.querySelectorAll('.gal-pending-remove')) {
            btn.addEventListener('click', () => this._leaveOut(row, draft, btn.closest('.gal-pending-photo')));
        }
    }

    _pendingHTML(row, photos) {
        const collected = countText(photos.length, 'photo');
        return `
            <h2 class="gal-section-title">${galleryState(row, this._channelBySlug(row.channelSlug)).key === 'draft'
                ? t('{photos} collected', { photos: collected })
                : t('Not published: {photos} added', { photos: collected })}</h2>
            <div class="gal-pending-photos">
                ${photos.map(p => `
                    <div class="gal-pending-photo" data-lib="${escapeHtml(p.libraryID)}" data-photo="${escapeHtml(p.photoID)}">
                        <img src="/api/library/${encodeURIComponent(p.libraryID)}/thumb/${encodeURIComponent(p.photoID)}" alt="" loading="lazy">
                        <button class="gal-pending-remove" title="${t('Leave this photo out')}">×</button>
                    </div>`).join('')}
            </div>`;
    }

    async _leaveOut(row, draft, card) {
        try {
            await ChannelAPI.removeDraftPhoto(row.channelSlug, draft.id, card.dataset.lib, card.dataset.photo);
            await this._load();
        } catch (err) {
            this._showDetailError(t('Could not remove the photo: ') + err.message);
        }
    }

    _showDetailError(message) {
        let el = this.container.querySelector('.gal-detail-error-banner');
        if (!el) {
            el = document.createElement('div');
            el.className = 'gal-detail-error-banner';
            this.container.querySelector('.gal-detail-main')?.prepend(el);
        }
        el.textContent = message;
    }
}
