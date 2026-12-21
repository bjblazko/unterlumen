// LibraryTab — Libraries mode: list, create, and browse photo libraries

/* --- Gallery date helpers --- */

// Returns a human-readable date range for a galleryListItem.
// "January 2026" · "January – March 2026" · "December 2025 – January 2026"
function _galleryDateRange(g) {
    const pub = new Date(g.publishedAt);
    const fmt = (d, opts) => d.toLocaleDateString(I18n.lang, opts);
    const MY = { month: 'long', year: 'numeric' };
    const MO = { month: 'long' };
    if (!g.updatedAt || g.updatedAt.startsWith('0001-')) return fmt(pub, MY);
    const upd = new Date(g.updatedAt);
    if (upd.getFullYear() === pub.getFullYear() && upd.getMonth() === pub.getMonth()) return fmt(pub, MY);
    if (upd.getFullYear() === pub.getFullYear()) return fmt(pub, MO) + ' – ' + fmt(upd, MY);
    return fmt(pub, MY) + ' – ' + fmt(upd, MY);
}

/* --- Library job progress --- */

// Library jobs (scan, index, previews, cleanup) all report
// {done, total, current, parent, finished, error}. An error also arrives with
// `finished`, so it is checked first.
function showLibraryProgress(activity, p, busyText) {
    if (p.error) return activity.fail(t('It stopped: {error}', { error: serverText(p.error) }));
    if (p.finished) return activity.done(t('Finished. {photos}.', { photos: countText(p.total, 'photo', 'photos') }));
    if (!p.total) return activity.busy(busyText);
    const current = p.current ? (p.parent ? `${p.parent}/${p.current}` : p.current) : '';
    return activity.count(p.done, p.total, { noun: 'photos', current });
}

/* --- LibraryTab --- */

const LIBRARY_LEDE = placeLede(t('A library catalogs a folder and every folder inside it — say Projects, with one subfolder per project — so you can search its photos, see them on the {map} and the {timeline}, and collect them into galleries. The photos stay where they are; the catalog and its thumbnails live in Unterlumen’s own data folder.', {
    map: placeLink('map', 'map', t('map')), timeline: placeLink('timeline', 'timeline', t('timeline')),
}));

// Words after a library's folder in the overview: shared, not connected, or
// shared by another installation. Words, so the state reads without colour.
function libraryStateWords(lib) {
    if (lib.missing) return ' \u00b7 not connected';
    if (lib.joinOffer) return ' \u00b7 shared by another installation';
    if (lib.shared) return ' \u00b7 shared';
    return '';
}

class LibraryTab {
    constructor(container) {
        this.container = container;
        this.currentLibrary = null;
        this._pane = null;
        this._infoPanel = null;
        this._filterPanel = null;
        this._resultsPane = null;
        this._cachedLibs = null;
        this._dialogs = new LibraryDialogs(this);
    }

    // The filter's results while they are on screen, otherwise the open
    // library's folders — in the overview that is nothing.
    getActivePaneForKeyboard() {
        if (this._resultsPane && this._resultsPane.container.style.display !== 'none') {
            return this._resultsPane;
        }
        return this._pane;
    }


    // Statistics of this library, of the folder shown in it (relative to the
    // library, so the address works on every machine).
    _openStats() {
        const lib = this.currentLibrary;
        if (!lib) { App.openStatistics({}); return; }
        App.openStatistics({ library: String(lib.id), path: this._pane?.path || '' });
    }

    render() {
        // A card that shows a scan holds a connection while the scan runs —
        // a check of a large library, many minutes. Every drawing of the list
        // added one, until the browser's six were taken and nothing else
        // loaded: whatever this place drew before lets go of them now.
        this._scanWatch?.abort();
        this._scanWatch = new AbortController();
        this.container.innerHTML = '';
        this.container.className = 'library-root';
        if (this.currentLibrary) {
            this._renderDetail();
        } else {
            this._renderList();
        }
    }

    /* --- Library list --- */

    _renderList() {
        const el = document.createElement('div');
        el.className = 'library-list-view';
        // The head and the list are one column, which the filter's results
        // replace — they have a head of their own — so the panels and the
        // tool strip beside them run the place's whole height.
        el.innerHTML = this._filterBodyHTML(`
            <div class="place-main" id="lib-list-main">
            ${placeHeaderHTML({
                title: t('Libraries'),
                actions: `<select class="btn btn-sm select-btn lib-sort-select" aria-label="${t('Sort libraries')}">
                        <option value="auto">${t('Recently added')}</option>
                        <option value="name">${t('Name')}</option>
                        <option value="manual">${t('Custom order')}</option>
                    </select>
                    <button class="btn btn-sm" id="lib-new-btn">${t('New library…')}</button>`,
                lede: LIBRARY_LEDE,
            })}
                <div class="library-list-body" id="lib-list-body"></div>
            </div>`);
        this.container.appendChild(el);
        el.querySelector('#lib-new-btn').addEventListener('click', () => this._dialogs.create());
        const body = el.querySelector('#lib-list-body');
        this._list = new LibraryList(this);
        this._list.wireSort(el.querySelector('.lib-sort-select'), body);
        this._listSelectionBar = new SelectionBar(el, {
            actions: ['collect', 'export', 'download', 'rename', 'location', 'metadata', 'organize', 'mark'],
            onAction: (action) => this._runSelectionAction(action),
        });
        this._mountFilter(el, el.querySelector('#lib-list-main'), null);
        this._syncInfoPanel();
        this._list.load(body);
    }

    openCreateDialogForPath(sourcePath) {
        this._dialogs.create(sourcePath);
    }

    /* --- Library detail --- */

    _openLibrary(lib) {
        this.currentLibrary = lib;
        this._pane = null;
        this._infoPanel = null;
        this.render();
        App.refreshLibraryVisibility();
    }

    // leaveLibrary forgets the open library, so the next render shows the
    // overview; the caller renders.
    leaveLibrary() {
        if (!this.currentLibrary) return;
        this.currentLibrary = null;
        this._pane = null;
        this._infoPanel = null;
        App.refreshLibraryVisibility();
    }

    // The overview with the filter already set — the way from a gallery or a
    // destination to its photos, across every library.
    async showFiltered(criteria) {
        this.currentLibrary = null;
        this._pane = null;
        this._infoPanel = null;
        this.render();
        App.refreshLibraryVisibility();
        // The filter reads its choices before it searches; meanwhile the
        // results area already says what is coming, not the overview.
        this._showFilterLoading(true, searchWords(criteria));
        try {
            await this._filterPanel.openWith(criteria);
        } catch (err) {
            this._showFilterLoading(false);
            throw err;
        }
        // On a phone the filter covers the screen: the photos come first,
        // the filter's count on its button says they are filtered.
        if (onPhone()) this._filterPanel.close();
    }

    // showPhoto opens a library at a folder with one photo selected and in
    // view. A filter's results give way, as they would to a folder link.
    async showPhoto(libraryId, relDir, name) {
        if (String(this.currentLibrary?.id) !== String(libraryId)) {
            this._startAt = { path: relDir, name };
            await this.openLibraryById(libraryId);
            this._startAt = null; // used up, or the library is gone
            return;
        }
        if (this.getActivePaneForKeyboard() !== this._pane) this._hideFilterResults();
        this._pane.primePreselect([name]);
        this._pane.load(relDir);
    }

    // Open a library by id — used by the sidebar's per-library entries.
    async openLibraryById(libraryId) {
        if (String(this.currentLibrary?.id) === String(libraryId)) return;
        const libs = this._cachedLibs?.length ? this._cachedLibs : await LibraryAPI.list().catch(() => []);
        const lib = libs.find(l => String(l.id) === String(libraryId));
        if (lib) this._openLibrary(lib);
    }

    // What only the library's folder can tell: that it is not connected, or
    // that another installation shares it and this library can join it.
    _libraryNoticeHTML(lib) {
        if (lib.missing) {
            return `<div class="library-notice">${t('{folder} is not connected. Connect its disk or NAS to see new photos; what is indexed stays readable.', { folder: escapeHtml(lib.sourcePath) })}</div>`;
        }
        if (lib.joinOffer) {
            return `<div class="library-notice">${t('Another installation shares this folder as “{name}”. Joining it gives this library that name and identity, so galleries name the same library on both; the index stays as it is.', { name: escapeHtml(lib.joinOffer.name) })}
                <button class="btn btn-sm" id="lib-join-btn">${t('Join “{name}”', { name: escapeHtml(lib.joinOffer.name) })}</button>
                <span id="lib-join-result"></span></div>`;
        }
        return '';
    }

    async _join(lib, btn) {
        const restore = Activity.button(btn, t('Joining\u2026'));
        try {
            const joined = await LibraryAPI.join(lib.id);
            this._cachedLibs = null;
            this._openLibrary(joined);
        } catch (err) {
            restore();
            this.container.querySelector('#lib-join-result').innerHTML = `<span class="form-hint form-hint--error">${escapeHtml(err.message)}</span>`;
        }
    }

    _renderDetail() {
        const lib = this.currentLibrary;
        const el = document.createElement('div');
        el.className = 'library-detail';
        el.innerHTML = `
            ${this._libraryNoticeHTML(lib)}
            ${this._filterBodyHTML('<div class="library-pane-wrap" id="lib-pane"></div>')}`;
        this.container.appendChild(el);
        el.querySelector('#lib-join-btn')?.addEventListener('click', (e) => this._join(lib, e.currentTarget));
        // Actions on a selection live in the bar, not in the header, so they
        // are never shown greyed out with no reason given.
        this._detailSelectionBar = new SelectionBar(el, {
            actions: ['collect', 'export', 'download', 'rename', 'location', 'metadata', 'organize', 'mark'],
            onAction: (action) => this._runSelectionAction(action),
        });
        const paneEl = el.querySelector('#lib-pane');
        this._mountFilter(el, paneEl, lib.id);
        this._infoPanel.onDirNavigate = (subPath) => this._pane?.load(subPath);
        this._pane = new LibraryPane(paneEl, lib.id, this._paneOptions(lib));
        this._syncInfoPanel();
        const start = this._startAt || { path: '' };
        this._startAt = null;
        if (start.name) this._pane.primePreselect([start.name]);
        this._pane.load(start.path);
    }

    // The open library's folders: leaving it, its ⋯, opening, focusing and
    // selecting photos.
    _paneOptions(lib) {
        const edit = () => this._dialogs.edit(lib, (updated) => {
            this.currentLibrary = { ...lib, ...updated };
            this.render();
        });
        return {
            sourcePath: lib.sourcePath,
            rootLabel: lib.name,
            onLeave: () => {
                this.leaveLibrary();
                this.render();
            },
            // What concerns the library as a whole, rare enough for the ⋯.
            libraryItems: () => this._libraryMenuItems(lib, edit),
            onImageClick: (path) => App.openViewer(path, this._pane),
            onFocusChange: (path, type) => (type === 'dir' ? this._onDirFocus(path) : this._onPhotoFocus(path)),
            onToolInvoke: (params) => App.handleToolInvoke({ ...params, sourcePath: lib.sourcePath }),
            onSlideshowInvoke: () => App.handleSlideshowInvoke(this._pane),
            onSelectionChange: () => this._updateSelectionBar(),
        };
    }

    /* --- Filter: one column, the same in the overview and in a library --- */

    // Statistics, Edit library… and the way to the folder in Folders: what
    // concerns the whole library, in the ⋯ of its head.
    // A phone looks; it does not edit libraries or open Folders.
    _libraryMenuItems(lib, edit) {
        const statistics = { id: 'statistics', label: t('Statistics'), onSelect: () => this._openStats() };
        if (onPhone()) return [statistics];
        const rel = absPathRelativeToBoundary(lib.sourcePath, App.config?.boundary);
        return [
            statistics,
            { id: 'edit-library', label: t('Edit library…'), onSelect: edit },
            rel === null
                ? { id: 'open-in-folders', label: t('Open in Folders'), disabled: true, title: t('The library is outside the folder this installation serves') }
                : { id: 'open-in-folders', label: t('Open in Folders'), onSelect: () => App.openFolder(rel) },
        ];
    }

    // The Filter toggle of the tool strip, with the panel glyph and the
    // number of criteria on.
    _filterButton() {
        const btn = panelToggleButton('Filter');
        btn.id = 'lib-filter-btn';
        btn.setAttribute('aria-controls', 'lib-filter-panel');
        return btn;
    }

    // `underHTML` is what the results replace — the list of libraries or the
    // library's own folders — while a criterion is set. The filter and the
    // info panel share the column on the right, one at a time.
    _filterBodyHTML(underHTML) {
        return `
            <div class="lib-filter-body">
                <div class="lib-filter-main">
                    ${underHTML}
                    <div class="library-pane-wrap" id="lib-results-pane" style="display:none"></div>
                </div>
                <div class="lib-filter-panel" id="lib-filter-panel"></div>
                <div class="lib-info-panel-container" id="lib-info-panel"></div>
            </div>`;
    }

    // scopeLibID: the library the filter starts with, or null for all of them.
    _mountFilter(el, underEl, scopeLibID) {
        this._filterEl = el;
        this._filterUnderEl = underEl;
        this._resultsPane = null;
        // Filter and Info each open their panel of the right-hand column;
        // one is open at a time.
        this._filterBtn = this._filterButton();
        this._infoBtn = panelToggleButton('Info');
        this._infoPanel = new InfoPanel(el.querySelector('#lib-info-panel'));
        this._infoPanel.attachToggle(this._infoBtn);
        el.querySelector('.lib-filter-body').appendChild(toolStrip(this._filterBtn, this._infoBtn));
        this._infoPanel.onToggle = () => {
            if (!this._infoPanel.expanded) return;
            this._filterPanel.close();
            this.getActivePaneForKeyboard()?._notifyFocusChange();
        };
        this._filterPanel = new LibraryFilterPanel(el.querySelector('#lib-filter-panel'), this._filterBtn, scopeLibID, this._filterCallbacks());
    }

    _filterCallbacks() {
        return {
            onResults: (photos, multiLib, pagination) => this._showFilterResults(photos, multiLib, pagination),
            // The column takes its width from the photos, so the justified
            // layout has to re-pack when it comes and goes. Open, the filter
            // has the column to itself.
            onOpen: () => {
                if (this._infoPanel.expanded) this._infoPanel._setExpanded(false);
                this._relayoutPhotos();
            },
            onClose: () => this._relayoutPhotos(),
            onActiveCount: (n) => this._updateFilterCount(n),
            onLoading: (on) => this._showFilterLoading(on),
            onError: () => this._resultsEl().classList.add('is-stale'),
            onCleared: () => this._hideFilterResults(),
        };
    }

    _relayoutPhotos() {
        const pane = this.getActivePaneForKeyboard();
        if (pane && pane.view === 'justified') pane._justifiedRenderer.scheduleRelayout();
    }

    // The button says how many filters are on, so a closed panel never hides
    // the reason why fewer photos are shown.
    _updateFilterCount(count) {
        const badge = this._filterBtn.querySelector('.lib-filter-btn-count');
        if (!badge) return;
        badge.textContent = count ? String(count) : '';
        badge.hidden = count === 0;
    }

    _resultsEl() {
        return this._filterEl.querySelector('#lib-results-pane');
    }

    // The first answer fills an empty area, so it says what it is doing. Later
    // answers replace results that are already there: those stay in view and
    // fade only if the answer is slow (the delay lives in the CSS).
    _showFilterLoading(isLoading, words = t('Searching…')) {
        const resultsEl = this._resultsEl();
        if (isLoading && resultsEl.style.display === 'none') {
            this._filterUnderEl.style.display = 'none';
            if (!this._resultsPane) {
                this._resultsActivity = Activity.in(resultsEl, words, { area: true });
            }
            resultsEl.style.display = '';
        } else if (!isLoading) {
            this._resultsActivity?.el.remove();
            this._resultsActivity = null;
        }
        resultsEl.classList.toggle('is-stale', isLoading && !!this._resultsPane);
    }

    _showFilterResults(photos, multiLib, pagination) {
        const resultsEl = this._resultsEl();
        if (!this._resultsPane) {
            this._resultsPane = new SearchResultPane(resultsEl, {
                onImageClick: (path) => App.openViewer(path, this._resultsPane),
                onFocusChange: (path) => this._onResultFocus(path),
                onSlideshowInvoke: () => App.handleSlideshowInvoke(this._resultsPane),
                onToolInvoke: (params) => App.handleToolInvoke({ ...params, sourcePath: this.currentLibrary?.sourcePath ?? null }),
                onSelectionChange: () => this._updateSelectionBar(),
            });
        }
        this._resultsPane.loadResults(photos, multiLib, pagination);
        this._filterUnderEl.style.display = 'none';
        resultsEl.style.display = '';
        this._syncInfoPanel();
        this._updateSelectionBar();
    }

    // The results pane is kept for reuse; hidden, it no longer takes keys.
    _hideFilterResults() {
        this._resultsEl().style.display = 'none';
        this._filterUnderEl.style.display = '';
        if (this._pane) this._pane._notifyFocusChange();
        else this._infoPanel?.clear();
        this._syncInfoPanel();
        this._updateSelectionBar();
    }

    // The info panel describes photos; beside the list of libraries there
    // is nothing for it to describe, so it is only there when a pane is.
    _syncInfoPanel() {
        const el = this._filterEl.querySelector('#lib-info-panel');
        const pane = this.getActivePaneForKeyboard();
        el.style.display = pane ? '' : 'none';
        // Info describes a photo or a folder; the list of libraries has none.
        if (this._infoBtn) this._infoBtn.hidden = !pane;
    }

    async _onResultFocus(path) {
        const infoPanel = this._infoPanel;
        if (!infoPanel || !infoPanel.expanded) return;
        if (!path) { infoPanel.clear(); return; }

        const info = this._resultsPane ? this._resultsPane.getPhotoInfo(path) : null;
        if (info) {
            infoPanel.loadFromURL(`/api/library/${info.libID}/photo/${info.photoID}/info`, `lib:${info.libID}:${info.photoID}`);
        } else {
            infoPanel.loadInfo(path);
        }
        if (!info) { infoPanel.setMetaContext(null); return; }

        try {
            const entries = await LibraryAPI.getMeta(info.libID, info.photoID);
            infoPanel.setMetaContext({
                entries,
                onUpsert: (k, v) => LibraryAPI.upsertMeta(info.libID, info.photoID, k, v),
                onDelete: (k) => LibraryAPI.deleteMeta(info.libID, info.photoID, k),
                refresh: () => LibraryAPI.getMeta(info.libID, info.photoID),
            });
        } catch {
            infoPanel.setMetaContext(null);
        }
    }

    // The active pane's selection drives the bar; "Show in Organize" needs a
    // folder or file that exists on disk under the browse root, which not
    // every selection has, so it says why when it cannot be used.
    _updateSelectionBar() {
        const pane = this.getActivePaneForKeyboard();
        const selected = pane?.getSelectedFiles() ?? [];
        const files = selected.length;
        const dirs = pane?.selectedDirs?.size ?? 0;
        const count = files + dirs;
        // The list view and an opened library each have their own bar; only
        // the one belonging to the visible screen may show anything.
        const active = this.currentLibrary ? this._detailSelectionBar : this._listSelectionBar;
        const other = this.currentLibrary ? this._listSelectionBar : this._detailSelectionBar;
        other?.update(0);
        const target = pane ? pane.getOpenInCommanderTarget() : null;
        active?.update(count, {
            onlyFolders: files === 0 && dirs > 0,
            onlyVideos: files > 0 && dirs === 0 && selected.every(isVideoName),
            disabled: {
                organize: target ? '' : (pane ? pane.organizeBtnHint() : t('Select photos to show them in Organize')),
            },
        });
    }

    _runSelectionAction(action) {
        const pane = this.getActivePaneForKeyboard();
        if (!pane) return;
        const sourcePath = this.currentLibrary?.sourcePath ?? null;
        if (action === 'collect') { this._openCollectModal(); return; }
        if (action === 'organize') {
            const target = pane.getOpenInCommanderTarget();
            if (target) App.openCommanderAt(target.dir, target.names);
            return;
        }
        const files = pane.getSelectedFiles();
        // Folders count for Download: they come with everything in them.
        if (action === 'download') {
            Originals.download(files, pane, { dirs: [...(pane.selectedDirs || [])], sourcePath });
            return;
        }
        if (action === 'mark') {
            App.markInPane(pane, pane.getActionableFiles());
            return;
        }
        if (action === 'rename' && App.renameSelectedFolder(pane)) return;
        if (!files.length) return;
        const tool = LIBRARY_SELECTION_TOOLS[action];
        if (tool) App.handleToolInvoke({ tool, files, path: pane.path, sourcePath });
    }

    // Resolves the current selection to library photo IDs and hands the
    // picking to CollectDialog. A selection can span several libraries (the
    // cross-library search), and it is still one gallery.
    async _openCollectModal() {
        const active = this.getActivePaneForKeyboard();
        const searchPane = active && active === this._resultsPane && active.selection.selected.size > 0 ? active : null;
        const lib = this.currentLibrary;
        const photoGroups = searchPane ? searchSelectionGroups(searchPane) : null;
        let selectedPaths = searchPane ? [] : await this._selectedPhotoPaths();
        if (!selectedPaths) return;
        // A folder stands for all in it, but videos that are hidden here are
        // not published unseen.
        if (!VideoPrefs.shown()) selectedPaths = selectedPaths.filter(p => !isVideoName(p));
        const videos = (searchPane ? searchPane.getSelectedFiles() : selectedPaths).filter(isVideoName).length;
        const count = photoGroups ? photoGroups.reduce((n, g) => n + g.photoIDs.length, 0) : selectedPaths.length;
        if (count === 0) return;
        new CollectDialog({
            count,
            videos,
            onCollect: async (choice) => {
                let groups = photoGroups;
                if (!groups) {
                    const photoIDs = await Promise.all(selectedPaths.map(p => LibraryAPI.photoIDByPath(lib.id, p)));
                    groups = [{ libID: lib.id, photoIDs: photoIDs.filter(Boolean) }];
                }
                return collectPhotoGroups(groups, choice);
            },
        }).open();
    }

    // The photos selected in the open library, a selected folder standing
    // for every photo in it; null when nothing is selected. Resolving
    // folders takes a round trip, done before the dialog so its count is
    // the real one.
    async _selectedPhotoPaths() {
        const pane = this._pane;
        if (!pane) return null;
        const paths = pane.getSelectedFiles();
        const dirs = Array.from(pane.selectedDirs || []);
        if (paths.length === 0 && dirs.length === 0) return null;
        if (dirs.length === 0) return paths;
        const n = dirs.length;
        const arrays = await App.whileSlow(n === 1 ? t('Collecting the photos of 1 folder…') : t('Collecting the photos of {n} folders…', { n: formatCount(n) }),
            () => Promise.all(dirs.map(d => pane.fetchRecursivePhotoPaths(d))));
        return paths.concat(arrays.flat());
    }

    async _onPhotoFocus(path) {
        const lib = this.currentLibrary;
        const infoPanel = this._infoPanel;
        if (!infoPanel || !infoPanel.expanded) return;
        if (!path) { infoPanel.clear(); return; }

        let info = this._pane?._photoMap?.get(path);
        if (!info) {
            console.warn('[library] _photoMap miss for', path, 'mapSize:', this._pane?._photoMap?.size);
            const photoID = await LibraryAPI.photoIDByPath(lib.id, path);
            if (!photoID) { infoPanel.clear(); return; }
            info = { photoID };
        }

        infoPanel.loadFromURL(`/api/library/${lib.id}/photo/${info.photoID}/info`, `lib:${lib.id}:${info.photoID}`);

        try {
            const entries = await LibraryAPI.getMeta(lib.id, info.photoID);
            infoPanel.setMetaContext({
                entries,
                onUpsert: (k, v) => LibraryAPI.upsertMeta(lib.id, info.photoID, k, v),
                onDelete: (k) => LibraryAPI.deleteMeta(lib.id, info.photoID, k),
                refresh: () => LibraryAPI.getMeta(lib.id, info.photoID),
            });
        } catch {
            infoPanel.setMetaContext(null);
        }
    }

    _onDirFocus(path) {
        const lib = this.currentLibrary;
        const infoPanel = this._infoPanel;
        if (!infoPanel || !infoPanel.expanded) return;
        if (!path) { infoPanel.clear(); return; }
        const sourcePath = lib.sourcePath.replace(/\/$/, '');
        const pathPrefix = path ? sourcePath + '/' + path : sourcePath;
        infoPanel.loadFolderInfo(path, { libId: lib.id, pathPrefix });
    }

}

/* --- Utilities --- */

// The selection's tools that open a dialog. Rename is always the batch
// dialog, even for one photo: it previews the result, and the single-file
// path was a browser prompt().
const LIBRARY_SELECTION_TOOLS = { export: 'export', location: 'set-location', metadata: 'edit-metadata', rename: 'batch-rename' };

// The photos selected among search results, grouped by their library.
function searchSelectionGroups(searchPane) {
    const byLib = new Map();
    for (const hint of searchPane.getSelectedFiles()) {
        const info = searchPane.getPhotoInfo(hint);
        if (!info) continue;
        if (!byLib.has(info.libID)) byLib.set(info.libID, []);
        byLib.get(info.libID).push(info.photoID);
    }
    return Array.from(byLib.entries()).map(([libID, photoIDs]) => ({ libID, photoIDs }));
}

function stripQuotes(s) {
    if ((s.startsWith("'") && s.endsWith("'")) ||
        (s.startsWith('"') && s.endsWith('"'))) {
        return s.slice(1, -1);
    }
    return s;
}


