// stats-place.js — the Statistics place: what the library photos have in
// common and how that changed, one topic at a time (ADR-0043). The overview
// shows a card per topic; the sidebar lists the same topics as sub-entries.

class StatsPane {
    constructor(container) {
        this.container = container;
        this._route = { topic: '', library: '', path: '' };
        this._granularity = '';
        this._generation = 0;
        this._pickGeneration = 0;
        this._drawn = false;
    }

    // The route comes from the address (App keeps it); every visit reads the
    // numbers again, since a scan may have changed them. The server caches them.
    // The photos shown belong to what was on screen, so a new topic or
    // scope replaces them: with all photos of the scope while the column is
    // kept open (photoColumnStartsOpen), else the column closes.
    show(route) {
        // A library's Statistics button names its library: the shared
        // filter takes it, so the other places show the same (ADR-0050).
        if (route.library && JSON.stringify(ScopeState.value.libraries) !== JSON.stringify([route.library])) {
            ScopeState.set({ libraries: [route.library] });
        }
        this._route = route;
        // Another topic is the same scope: the filter's choices stay.
        this._filter?.sync({ reload: App.previousMode !== 'statistics' });
        this._setStage(null);
        this._hidePhotos();
        this._allPhotosDue = photoColumnStartsOpen(STATS_PHOTOS_KEY);
        return this.render();
    }

    async render() {
        if (!this.container.firstChild) this._buildShell();
        const generation = ++this._generation;
        const libs = await LibraryAPI.list().catch(() => null);
        if (generation !== this._generation) return;
        if (libs === null) { this._note(t('The libraries could not be read. Reload the page to try again.'), true); return; }
        this._libs = libs;
        // The one library in scope: named by the route, or the only one the
        // filter keeps. A folder belongs to the route's library.
        const chosen = ScopeState.value.libraries;
        const only = chosen?.length === 1 ? chosen[0] : this._route.library;
        this._lib = libs.find(l => String(l.id) === only) || null;
        const topic = statsTopic(this._route.topic);
        this._drawHead(topic);
        if (libs.length === 0) {
            this._note(t('No libraries yet. Statistics count the photos in a library — {link}.', { link: placeLink('library', 'libraries', t('add one under Libraries')) }));
            return;
        }
        // Another topic, or the overview, shows nothing of the one before
        // while its own is read: its head is already the new one.
        if (this._shown && this._shown.topic !== topic) this._clear();
        let data;
        try {
            data = await this._whileLoading(() => this._read(topic));
        } catch (err) {
            if (generation === this._generation) this._note(t('The statistics could not be read: {err}. Reload the page to try again.', { err: escapeHtml(err.message) }), true);
            return;
        }
        if (generation !== this._generation) return;
        this._drawCount(data.snap);
        if (data.snap.totalPhotos === 0) { this._note(this._nothingCounted(data.snap)); return; }
        this._noteEl.hidden = true;
        this._shown = { topic, data, people: data.people };
        this._compare.setNames((data.people?.people ?? []).map(p => p.name));
        this._drawData();
        this._drawn = true;
        if (this._allPhotosDue) {
            this._allPhotosDue = false;
            this._showAllPhotos();
        }
    }

    _buildShell() {
        this.container.innerHTML = `
            <div class="stats-place">
                <div class="stats-body">
                    <div class="place-main">
                        <div class="stats-head"></div>
                        <div class="stats-main"></div>
                        <div class="stats-note" hidden></div>
                    </div>
                </div>
            </div>`;
        this._head = this.container.querySelector('.stats-head');
        // The shared filter (ADR-0050): one for the place, moved into each
        // new head. A change counts again, once the choice rests a moment.
        this._filter = new ScopeFilter({ onOpen: () => this._hidePhotos() });
        // Compare redraws what was read; it asks the server nothing.
        this._compare = new PeopleCompare({ onChange: () => { if (this._shown) this._drawData(); } });
        ScopeState.onChange(() => {
            if (App.mode !== 'statistics') return;
            const lib = this._route.library;
            if (this._route.path && JSON.stringify(ScopeState.value.libraries) !== JSON.stringify([lib])) {
                App.openStatistics({ ...this._route, library: '', path: '' });
                return;
            }
            clearTimeout(this._filterTimer);
            this._filterTimer = setTimeout(async () => {
                await this.render();
                // The photos in the column count within the filter too.
                if (this._photos.el.hidden || !this._shownCriterion) return;
                if (this._shownCriterion.all) this._showAllPhotos();
                else this._showPhotos(this._shownCriterion);
            }, 250);
        });
        this._main = this.container.querySelector('.stats-main');
        this._noteEl = this.container.querySelector('.stats-note');
        this._photos = new PhotoColumn({
            onOpen: (photos, index) => openLibraryPhotos(photos, index),
            onClose: () => this.closePhotos(),
            label: t('Photos of the value picked in a chart'),
            emptyText: t('No photos match. Some charts count a value the photos only carry in part.'),
        });
        this._photos.el.id = 'stats-photos';
        this._photos.el.hidden = true;
        // Photos opens the column with every photo counted, as the head's
        // count does; a value picked in a chart fills it with its own.
        this._photosBtn = panelToggleButton('Photos');
        this._photosBtn.addEventListener('click', () => {
            if (this._photos.el.hidden) { keepPhotoColumnOpen(STATS_PHOTOS_KEY, true); this._showAllPhotos(); } else this.closePhotos();
        });
        this.container.querySelector('.stats-body').append(this._filter.panel, this._photos.el, toolStrip(this._filter.toggle, this._photosBtn));
        // Cards, the way back and the links in a note are addresses; go there
        // as the sidebar does, without a reload.
        this.container.addEventListener('click', (e) => {
            const link = e.target.closest('a[data-stats-topic]');
            if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            App.openStatistics({ ...this._route, topic: link.dataset.statsTopic });
        });
    }

    // _drawData draws what was read, with the people compared first.
    _drawData() {
        const { topic, data, people } = this._shown;
        data.people = peopleCompared(people, this._compare.names);
        this._main.innerHTML = '';
        this._drawIndexing(data.snap, topic && (data.colour || data.colourSpace));
        if (topic) this._drawTopic(topic, data);
        else this._drawOverview(data);
        this._labelStageButtons();
    }

    /* --- Head: where we are, what is counted --- */

    _drawHead(topic) {
        const hasTimeline = topic ? topic.charts.some(c => ['tl', 'colour', 'colourSpace', 'exposureSpace', 'people', 'things'].includes(c.source) && c.periods !== false) : false;
        // A topic's title is the way back and its name, as a detail page's is.
        const title = topic
            ? `<nav class="gal-crumbs" aria-label="${t('Breadcrumb')}"><a class="link-btn stats-back" href="${statsHash({ ...this._route, topic: '' })}" data-stats-topic="">${t('Statistics')}</a><span class="gal-crumb-sep">/</span><span class="gal-crumb-here stats-title">${escapeHtml(topic.label)}</span></nav>`
            : '<span class="stats-title">' + t('Statistics') + '</span>';
        this._head.innerHTML = placeHeaderHTML({
            title,
            meta: '<span class="stats-count"></span>',
            actions: `<div class="stats-scope">${this._lib && this._route.path ? this._folderHTML() : ''}</div>${hasTimeline ? this._granularitySelectHTML() : ''}`,
            lede: placeLede(t('What the photos in your {libraries} have in common, and how that changed. Click a bar, a slice or a point to see its photos.', { libraries: placeLink('library', 'libraries', t('libraries')) })),
        });
        this._head.querySelector('.stats-scope').appendChild(this._filter.el);
        // People side by side, in the People topic: which ones its charts show.
        if (topic?.id === 'people') this._head.querySelector('.stats-scope').after(this._compare.el);
        this._head.querySelector('.stats-whole-library')?.addEventListener('click', () => {
            App.openStatistics({ ...this._route, path: '' });
        });
        this._head.querySelector('.stats-granularity')?.addEventListener('change', (e) => {
            this._granularity = e.target.value;
            this.render();
        });
    }

    _folderHTML() {
        return `<span class="stats-folder"><span class="stats-folder-label">${t('Folder')}</span>
            <span class="stats-folder-path">${escapeHtml(this._route.path)}</span></span>
            <button class="btn btn-sm stats-whole-library">${t('Whole library')}</button>`;
    }

    _granularitySelectHTML() {
        const opts = [['', t('Auto')], ['month', t('Months')], ['year', t('Years')]].map(([v, label]) =>
            `<option value="${v}"${v === this._granularity ? ' selected' : ''}>${label}</option>`).join('');
        return `<label class="stats-period"><span class="stats-period-label">${t('Periods')}</span>
            <select class="btn btn-sm select-btn stats-granularity" aria-label="${t('Periods')}">${opts}</select></label>`;
    }

    _drawCount(snap) {
        const n = snap.totalPhotos;
        this._head.querySelector('.stats-count').innerHTML = countHTML(n, 'photo');
    }

    _nothingCounted(snap) {
        if (snap.gonePhotos > 0) return t('The {gonePhotos} photos here were not found in their folders. Edit library → Maintenance → Remove deleted photos checks them again.', { gonePhotos: formatCount(snap.gonePhotos) });
        if (this._route.path) return t('This folder holds no photos.');
        return this._lib ? t('This library holds no photos yet. Scan it under Libraries to count them.') : t('Your libraries hold no photos yet.');
    }

    // Photos an older version left marked as not found. Checking again (Remove
    // deleted photos) finds those still there and takes the others out.
    _drawGone(snap) {
        const p = document.createElement('div');
        p.className = 'stats-gone';
        const n = snap.gonePhotos;
        p.innerHTML = `<span>${n === 1 ? t('1 photo was not found in its folder — deleted or moved outside Unterlumen — and is not counted. Checking the folders again finds those still there and takes the others out of the library.') : t('{n} photos were not found in their folders — deleted or moved outside Unterlumen — and are not counted. Checking the folders again finds those still there and takes the others out of the library.', { n: formatCount(n) })}</span>
            <button type="button" class="btn btn-sm">${t('Check the folders again')}</button>
            <span class="stats-gone-progress"></span>`;
        const btn = p.querySelector('button');
        btn.addEventListener('click', async () => {
            const restore = Activity.button(btn, t('Removing…'));
            const progress = Activity.in(p.querySelector('.stats-gone-progress'), t('Checking the folders…'));
            try {
                for (const id of snap.goneLibraries ?? []) {
                    await LibraryAPI.cleanup(id, (pr) => showLibraryProgress(progress, pr, t('Checking the folders…')));
                }
            } catch (err) {
                restore();
                progress.fail(t('They were not removed: {err}', { err: err.message }));
                return;
            }
            this.render();
        });
        this._main.appendChild(p);
    }

    // colour: the Colour topic's numbers, which only count analysed photos.
    _drawIndexing(snap, colour) {
        const lines = [];
        if (colour?.analysedPhotos > 0 && colour.unanalysedPhotos > 0) lines.push(`${formatCount(colour.unanalysedPhotos)} photos have not been analysed yet, so the colours are not complete.`);
        lines.push(...(snap.warnings ?? []));
        if (snap.gonePhotos > 0) this._drawGone(snap);
        if (!lines.length) return;
        const p = document.createElement('p');
        p.className = 'stats-incomplete';
        p.textContent = lines.join(' ');
        this._main.appendChild(p);
    }

    /* --- Reading --- */

    // The scope as the server takes it: library ids and an absolute folder.
    // As [key, value] pairs, since the filter's cameras and lenses repeat.
    _scopeParams() {
        const pairs = ScopeState.params();
        if (this._lib && this._route.path) {
            const root = this._lib.sourcePath.replace(/\/$/, '');
            pairs.push(['pathPrefix', `${root}/${this._route.path}`]);
        }
        return pairs;
    }

    // The overview's cards and every topic with a development over time need
    // the timeline, the colours or the points of a 3D view as well.
    async _read(topic) {
        const scope = this._scopeParams();
        const over = [...scope, ...(this._granularity ? [['granularity', this._granularity]] : [])];
        const needs = source => !topic || topic.charts.some(c => c.source === source);
        const [snap, tl, colour, colourSpace, exposureSpace, spaceTime, people, things] = await Promise.all([
            this._fetch('/api/library/statistics', scope),
            needs('tl') ? this._fetch('/api/library/timeline', over) : null,
            needs('colour') ? this._fetch('/api/library/colour', over) : null,
            needs('colourSpace') ? this._fetch('/api/library/colour-space', over) : null,
            needs('exposureSpace') ? this._fetch('/api/library/exposure-space', over) : null,
            needs('spaceTime') ? this._fetch('/api/library/space-time', scope) : null,
            needs('people') ? Promise.all([this._fetch('/api/library/people-stats', over), peopleBirthdays()])
                .then(([ps, birthdays]) => ({ ...ps, birthdays })) : null,
            needs('things') ? this._fetch('/api/library/things-stats', over) : null,
        ]);
        const [inGroups, space] = await Promise.all([this._readInsights(topic, scope), this._readSpaces(topic, scope)]);
        return { snap, tl: continuousTimeline(tl), colour: continuousColour(colour), colourSpace, exposureSpace, spaceTime, people, things, in: inGroups, space };
    }

    // The tallies of the views of 2026-11-02 ("in:group" sources), one
    // request per group the topic's charts read.
    async _readInsights(topic, scope) {
        const groups = [...statsSources(topic, 'in:')];
        const answers = await Promise.all(groups.map(g => this._fetch('/api/library/insights', [...scope, ['group', g]])));
        return Object.fromEntries(groups.map((g, i) => [g, answers[i]]));
    }

    // The point clouds of the 3D views ("space:view" sources); never for the
    // overview, whose cards leave them out.
    async _readSpaces(topic, scope) {
        const views = [...statsSources(topic, 'space:')];
        const answers = await Promise.all(views.map(v => this._fetch('/api/library/space', [...scope, ['view', v]])));
        return Object.fromEntries(views.map((v, i) => [v, answers[i]]));
    }

    async _fetch(url, params) {
        const qs = new URLSearchParams(params).toString();
        const r = await fetch(qs ? `${url}?${qs}` : url);
        if (!r.ok) throw new Error(serverText(await r.text()) || r.statusText);
        return r.json();
    }

    // Words only after 400 ms (Activity), and only while nothing is shown
    // yet; a revisit refreshes behind what is already there.
    // Words while nothing is shown (Activity: after 400 ms, the seconds after
    // three); a refresh of what is shown — the same topic in another scope —
    // fades it until the new counts are there.
    async _whileLoading(read) {
        if (this._drawn) {
            this._main.classList.add('is-stale');
            try {
                return await read();
            } finally {
                this._main.classList.remove('is-stale');
            }
        }
        this._noteEl.hidden = false;
        Activity.in(this._noteEl, t('Counting the photos…'), { area: true });
        const result = await read();
        this._noteEl.hidden = true;
        this._noteEl.innerHTML = '';
        return result;
    }

    _clear() {
        this._main.innerHTML = '';
        this._drawn = false;
        this._shown = null;
    }

    _note(html, isError = false) {
        this._main.innerHTML = '';
        this._drawn = false;
        this._noteEl.hidden = false;
        this._noteEl.classList.toggle('stats-note-error', isError);
        this._noteEl.innerHTML = `<p>${html}</p>`;
    }

    /* --- Overview and topics --- */

    _drawOverview(data) {
        const cards = document.createElement('div');
        cards.className = 'stats-cards';
        for (const topic of STATS_TOPICS) {
            const card = document.createElement('a');
            card.className = 'stats-card';
            card.href = statsHash({ ...this._route, topic: topic.id });
            card.dataset.statsTopic = topic.id;
            card.innerHTML = `
                <span class="stats-card-title">${escapeHtml(topic.label)}</span>
                <span class="stats-card-blurb">${escapeHtml(topic.blurb)}</span>
                <span class="stats-card-previews" aria-hidden="true"></span>`;
            cards.appendChild(card);
            this._drawPreviews(card.querySelector('.stats-card-previews'), overviewCharts(topic, data), data);
        }
        this._main.appendChild(cards);
    }

    // A card's previews are pictures of the topic, not read: each chart small
    // with its title, so a card shows there is more than one.
    _drawPreviews(el, charts, data) {
        for (const chart of charts) {
            const cell = document.createElement('span');
            cell.className = 'stats-card-preview' + (chart.stage ? ' stats-card-preview--stage' : '');
            cell.innerHTML = `<span class="stats-card-preview-title">${escapeHtml(chart.title)}</span><span class="stats-card-preview-chart"></span>`;
            el.appendChild(cell);
            drawSafely(cell.querySelector('.stats-card-preview-chart'), chartEl => {
                if (chart.preview) chart.preview(chartEl, data);
                else chart.render(chartEl, data, () => {});
                chartEl.querySelector('.stats-svg')?.style.removeProperty('max-width');
            });
        }
    }

    // A topic's charts come first at the reading width; its stages (3D views)
    // follow at the page's width. Opening with a 3D view, a topic's charts
    // went unnoticed below it.
    _drawTopic(topic, data) {
        const charts = shownCharts(topic, data);
        const grid = document.createElement('div');
        grid.className = 'stats-grid';
        for (const chart of charts.filter(c => !c.stage)) grid.appendChild(this._chartCard(chart, data));
        if (grid.firstChild) this._main.appendChild(grid);
        const stages = charts.filter(c => c.stage);
        if (stages.length) {
            const row = document.createElement('div');
            row.className = 'stats-stages';
            for (const chart of stages) row.appendChild(this._chartCard(chart, data));
            this._main.appendChild(row);
        }
    }

    _chartCard(chart, data) {
        const card = document.createElement('section');
        card.className = 'stats-chart' + (chart.full ? ' stats-chart--full' : '');
        const coverage = chart.coverage ? coverageLine(chart.coverage(data), data.snap.totalPhotos) : '';
        const sub = [chart.subtitle, coverage].filter(Boolean).join(' · ');
        const title = `<h2 class="stats-chart-title">${escapeHtml(chart.title)}</h2>`;
        card.innerHTML = `
            ${chart.stage ? `<div class="stats-chart-head">${title}<button class="btn btn-sm stats-stage-btn"></button></div>` : title}
            ${sub ? `<p class="stats-chart-subtitle">${escapeHtml(sub)}</p>` : ''}
            <div class="stats-chart-content"></div>`;
        card.querySelector('.stats-stage-btn')?.addEventListener('click', () => this._setStage(this._stage ? null : card));
        drawSafely(card.querySelector('.stats-chart-content'), el => chart.render(el, data, c => this._pick(c)));
        return card;
    }

    /* --- Full view --- */

    // A stage chart (card) and the photo column over the whole window, dark
    // in both themes (ADR-0046); the head and the other charts step aside.
    // null leaves the full view.
    _setStage(card) {
        this._stage?.classList.remove('stats-chart--staged');
        this._stage = card;
        card?.classList.add('stats-chart--staged');
        const place = this.container.querySelector('.stats-place');
        if (!place) return;
        place.classList.toggle('stats-place--stage', !!card);
        if (card) place.dataset.theme = 'dark';
        else delete place.dataset.theme;
        this._labelStageButtons();
    }

    _labelStageButtons() {
        for (const btn of this._main?.querySelectorAll('.stats-stage-btn') ?? []) {
            btn.textContent = btn.closest('.stats-chart') === this._stage ? t('Leave full view') : t('Full view');
        }
    }

    // Escape leaves the full view before it closes the photos; returns
    // whether there was one to leave.
    leaveStage() {
        if (!this._stage) return false;
        this._setStage(null);
        return true;
    }

    /* --- The photos of a picked value --- */

    // Before a value is picked, the column holds every photo in the scope.
    _showAllPhotos() {
        const v = ScopeState.value;
        const onlyLibrary = v.libraries?.length === 1 && v.models === null && v.lenses === null && !v.from && !v.until;
        const where = this._route.path ? t('in {folder}', { folder: this._route.path })
            : onlyLibrary && this._lib ? t('in {library}', { library: this._lib.name })
            : ScopeState.narrowed() ? t('within the filter') : t('in all libraries');
        return this._showPhotos({ subject: t('All photos {where}', { where: where }), params: {}, all: true });
    }

    // A value picked in a chart opens the column, and keeps it open on the
    // next visit.
    _pick(criterion) {
        keepPhotoColumnOpen(STATS_PHOTOS_KEY, true);
        return this._showPhotos(criterion);
    }

    // A criterion is { subject, params }: what the photos have in common, and
    // the search that finds them, within the scope shown.
    async _showPhotos(criterion) {
        const { subject, params } = criterion;
        this._shownCriterion = criterion;
        const generation = ++this._pickGeneration;
        const query = { ...params, scope: this._scopeParams() };
        const read = async (offset) => {
            const page = await LibraryAPI.search({ ...query, offset, limit: STATS_PHOTOS_PAGE });
            return {
                total: page.total,
                photos: page.results.map(r => ({ lib: r.libraryID, id: r.id, name: r.filename, taken: r.dateTaken })),
            };
        };
        let first;
        try {
            first = await read(0);
        } catch (err) {
            App.showToast(t('The photos could not be read: {err}', { err: err.message }));
            return;
        }
        if (generation !== this._pickGeneration) return;
        this._filter.close();
        this._photos.el.hidden = false;
        setPanelToggle(this._photosBtn, true);
        this._photos.show(first.photos, {
            subject,
            total: first.total,
            more: async (offset) => (await read(offset)).photos,
        });
    }

    // Escape or Done closes the column, and it stays closed on the next visit;
    // returns whether there was one to close.
    closePhotos() {
        if (!this._hidePhotos()) return false;
        keepPhotoColumnOpen(STATS_PHOTOS_KEY, false);
        return true;
    }

    _hidePhotos() {
        this._pickGeneration++;
        if (!this._photos || this._photos.el.hidden) return false;
        this._photos.el.hidden = true;
        setPanelToggle(this._photosBtn, false);
        return true;
    }
}

// Where this browser keeps whether the column is open.
const STATS_PHOTOS_KEY = 'stats-photos-open';

// Photos read at a time for the column; more follow as it scrolls.
const STATS_PHOTOS_PAGE = 200;

// The charts a topic shows for this data.
function shownCharts(topic, data) {
    return topic.charts.filter(c => !c.when || c.when(data));
}

// statsSources are the groups (after prefix) that a topic's charts read.
// The overview reads none of them: its cards draw only charts from the
// snapshot and the older sources (statsPreviewable), so it stays as quick as
// it was — on a NAS each library's queries run one after another.
function statsSources(topic, prefix) {
    if (!topic) return new Set();
    return new Set(topic.charts.map(c => c.source).filter(src => src?.startsWith(prefix)).map(src => src.slice(prefix.length)));
}

function statsPreviewable(chart) {
    return !chart.noPreview && !chart.source?.startsWith('in:') && !chart.source?.startsWith('space:');
}

// The charts a topic's card shows small: up to four charts, or two and the
// first stage, which takes the card's width.
function overviewCharts(topic, data) {
    const charts = shownCharts(topic, data).filter(statsPreviewable);
    const stage = charts.find(c => c.stage);
    const flat = charts.filter(c => !c.stage).slice(0, stage ? 2 : 4);
    return stage ? [...flat, stage] : flat;
}

// A chart that cannot draw its data says so instead of taking the page down.
function drawSafely(el, draw) {
    try {
        draw(el);
    } catch (err) {
        console.error(err);
        el.innerHTML = '<p class="stats-nodata">' + t('This chart could not be drawn.') + '</p>';
    }
}

// "412 of 1,000 photos" when a chart only knows some of the photos.
function coverageLine(valueCounts, total) {
    const n = (valueCounts ?? []).reduce((s, v) => s + v.count, 0);
    return n < total ? t('{n} of {photos}', { n: formatCount(n), photos: countText(total, 'photo') }) : '';
}
