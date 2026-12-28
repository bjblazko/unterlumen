// Wastebin — tracks files marked for deletion and owns the review UI

class Wastebin {
    constructor() {
        this._items = new Map();
        this.selected = new Set();
        this._lastClickedIndex = -1;
    }

    get size() { return this._items.size; }

    isMarked(path) { return this._items.has(path); }

    mark(selectedPaths, entries, currentDir, photoMeta = null) {
        for (const path of selectedPaths) {
            if (this._items.has(path)) continue;
            const entry = entries.find(e => {
                const fp = currentDir ? `${currentDir}/${e.name}` : e.name;
                return fp === path;
            });
            if (entry) {
                const meta = photoMeta ? photoMeta[path] : null;
                this._items.set(path, {
                    name: entry.name,
                    label: entry.label || entry.name,
                    type: entry.type,
                    date: entry.date,
                    size: entry.size,
                    dir: currentDir,
                    ...(meta || {}),
                });
            }
        }
        this._updateBadge();
    }

    // markFile marks one file seen outside a pane (Duplicates); info is
    // what the review shows and how the file is deleted.
    markFile(path, info) {
        this._items.set(path, info);
        this._updateBadge();
    }

    restore(paths) {
        for (const path of paths) this._items.delete(path);
        this._updateBadge();
    }

    selectAll() {
        this._items.forEach((_, p) => this.selected.add(p));
    }

    async permanentlyDelete(paths, onRefresh, afterDelete) {
        const filePaths = Array.from(paths);
        // The folders the deleted photos were in, relative to the boundary:
        // those left empty are offered for removal afterwards.
        const folders = new Set();
        const deleteAndNote = async (file) => {
            const item = this._items.get(file);
            const r = await this._deleteOne(file, item);
            if (r && (r.success || (r.error && r.error.includes('no such file')))) {
                this._items.delete(file);
                const folder = r.success ? folderOfDeleted(file, item, r) : null;
                if (folder) folders.add(folder);
            }
            return r;
        };
        const finish = async () => {
            this._updateBadge();
            this._emptied = await emptiedFolders([...folders]);
            if (onRefresh) onRefresh();
            if (afterDelete) afterDelete();
        };

        if (filePaths.length > 5) {
            const dialog = new ProgressDialog();
            dialog.open(filePaths, {
                title: t('Deleting files'),
                done: t('Deleted'),
                action: async (file) => {
                    try {
                        return (await deleteAndNote(file)) || { success: true };
                    } catch (err) {
                        return { success: false, error: err.message };
                    }
                },
                onComplete: finish,
            });
            return;
        }

        const failures = [];
        for (const file of filePaths) {
            try {
                const r = await deleteAndNote(file);
                if (r && !r.success && !(r.error && r.error.includes('no such file'))) {
                    failures.push(`${file}: ${r.error}`);
                }
            } catch (err) {
                failures.push(`${file}: ${err.message}`);
            }
        }
        // Failures belong on the screen that caused them, not in an alert box
        // the user has to dismiss before seeing what is left.
        this._lastFailures = failures;
        await finish();
    }

    // _deleteOne deletes one marked item the way it was marked: a library
    // photo by its library and ID, a file seen in Duplicates by its path,
    // a library folder by where it lies on disk, the rest by its path in
    // Folders.
    async _deleteOne(file, item) {
        if (item?.byPath) return LibraryAPI.deleteFile(item.libID, file);
        if (item?.libID && item?.photoID) return LibraryAPI.deletePhoto(item.libID, item.photoID);
        if (item && 'diskPath' in item && item.diskPath === null) {
            return { file, success: false, error: t('it lies outside the folder this installation serves') };
        }
        const result = await API.delete([item?.diskPath ?? file]);
        return result.results[0];
    }

    // The question after a delete: the folders it left empty, kept or removed.
    _emptiedHTML() {
        const folders = this._emptied || [];
        if (!folders.length) return '';
        const one = folders.length === 1;
        const names = folders.map(f => `<li class="wastebin-emptied-path">${escapeHtml(f)}</li>`).join('');
        return `
            <div class="wastebin-emptied" role="group" aria-label="${t('Empty folders')}">
                <p>${one ? t('Deleting left this folder empty:') : t('Deleting left {n} folders empty:', { n: formatCount(folders.length) })}</p>
                <ul>${names}</ul>
                ${this._emptiedError ? `<p class="wastebin-emptied-error">${escapeHtml(this._emptiedError)}</p>` : ''}
                <div class="wastebin-emptied-actions">
                    <button class="btn btn-sm" id="wb-keep-folders">${one ? t('Keep it') : t('Keep them')}</button>
                    <button class="btn btn-sm" id="wb-remove-folders">${one ? t('Remove folder') : t('Remove {n} folders', { n: formatCount(folders.length) })}</button>
                </div>
            </div>`;
    }

    _attachEmptied(containerEl, onRefresh) {
        containerEl.querySelector('#wb-keep-folders')?.addEventListener('click', () => {
            this._emptied = [];
            this._emptiedError = '';
            this.render(containerEl, onRefresh);
        });
        containerEl.querySelector('#wb-remove-folders')?.addEventListener('click', async (e) => {
            Activity.button(e.currentTarget, 'Removing…');
            const failed = await removeEmptied(this._emptied);
            App.leaveRemovedFolders(this._emptied.filter(f => !failed.some(x => x.file === f)));
            // A folder that could not be removed stays in the question, and
            // the question says why.
            this._emptied = failed.map(f => f.file);
            this._emptiedError = failed.map(f => t('{folder} was not removed: {err}.', { folder: f.file, err: f.error })).join(' ');
            if (onRefresh) onRefresh();
            this.render(containerEl, onRefresh);
        });
    }

    // Deleting from disk confirms in place, naming the count, rather than
    // through a browser confirm() box. Photos that are in a published gallery
    // are asked about: the gallery has its own copies, which stay online.
    async _askDelete(containerEl, onRefresh, paths, button) {
        const restore = Activity.button(button, t('Checking galleries…'));
        let galleries = [];
        let unchecked = '';
        try {
            galleries = await GalleryPhotosAPI.holding(goingPayload([...paths].map(p => [p, this._items.get(p)])));
        } catch (err) {
            unchecked = t('Whether they are in a published gallery could not be checked: {err}', { err: err.message });
        }
        restore();
        const actionsEl = containerEl.querySelector('#wb-actions');
        if (!button.isConnected || !actionsEl) return; // something else is shown by now

        const dirCount = [...paths].filter(p => this._items.get(p)?.type === 'dir').length;
        const what = describeDeletion(paths.size, dirCount);
        const one = galleries.length === 1;
        const choices = galleries.length
            ? `<button class="btn btn-sm btn-danger" id="wb-delete-confirm">${one ? t('Delete, leave in the gallery') : t('Delete, leave in the galleries')}</button>
               <button class="btn btn-sm btn-danger" id="wb-delete-everywhere">${one ? t('Delete and take out of the gallery') : t('Delete and take out of the galleries')}</button>`
            : `<button class="btn btn-sm btn-danger" id="wb-delete-confirm">${t('Delete {what}', { what })}</button>`;
        actionsEl.innerHTML = `
            <span class="wastebin-question">${t('Delete {what} from disk?', { what })}${dirCount ? ' ' + t('A folder goes with everything inside it.') : ''} ${t('This can’t be undone: Unterlumen keeps no copy, and only a backup restores what is deleted.')}</span>
            ${galleriesQuestionHTML(galleries)}
            <span class="wastebin-delete-error" role="status">${escapeHtml(unchecked)}</span>
            <button class="btn btn-sm" id="wb-delete-cancel">${t('Cancel')}</button>
            ${choices}`;

        const afterDelete = () => {
            this.selected.clear();
            this.render(containerEl, onRefresh);
        };
        actionsEl.querySelector('#wb-delete-cancel').addEventListener('click', () => this.render(containerEl, onRefresh));
        actionsEl.querySelector('#wb-delete-confirm').addEventListener('click', () => this.permanentlyDelete(paths, onRefresh, afterDelete));
        actionsEl.querySelector('#wb-delete-everywhere')?.addEventListener('click', (e) =>
            this._deleteEverywhere(actionsEl, e.currentTarget, galleries, () => this.permanentlyDelete(paths, onRefresh, afterDelete)));
    }

    // Out of the galleries first: their records in the sidecars can only be
    // cleared while the photos are there. When that fails, nothing is deleted.
    async _deleteEverywhere(actionsEl, button, galleries, deletePhotos) {
        const others = [...actionsEl.querySelectorAll('button')].filter(b => b !== button);
        others.forEach(b => { b.disabled = true; });
        const restore = Activity.button(button, t('Taking out…'));
        try {
            await takeOutOfGalleries(galleries);
        } catch (err) {
            restore();
            others.forEach(b => { b.disabled = false; });
            actionsEl.querySelector('.wastebin-delete-error').textContent = `${t('Nothing was deleted from disk.')} ${err.message}`;
            return;
        }
        await deletePhotos();
    }

    _updateBadge() {
        const countEl = document.getElementById('wastebin-count');
        if (!countEl) return;
        const count = this._items.size;
        // Empty, the pill is hidden by .nav-count:empty; a display set here
        // would undo the pill's own and put its number at the top.
        countEl.textContent = count > 0 ? count : '';
    }

    render(containerEl, onRefresh) {
        this._lastClickedIndex = -1;
        const items = Array.from(this._items.entries());

        if (items.length === 0) {
            containerEl.innerHTML = `
                <div class="browse-container">
                    ${placeHeaderHTML({ title: t('Marked for deletion') })}
                    ${this._emptiedHTML()}
                    <div class="wastebin-empty-box">
                        <strong>${t('Nothing marked')}</strong>
                        <span>${t('Select photos or folders in Folders or a library and press Backspace to mark them. They stay on disk until you delete them here.')}</span>
                        <div><button class="btn" id="wb-go-folders">${t('Go to Folders')}</button></div>
                    </div>
                </div>`;
            containerEl.querySelector('#wb-go-folders').addEventListener('click', () => App.setMode('browse'));
            this._attachEmptied(containerEl, onRefresh);
            return;
        }

        const selectedCount = this.selected.size;
        const deleteCount = selectedCount || items.length;
        // Say what marking means, because "marked" is not "deleted" — nothing
        // leaves the disk until it is deleted here.
        const header = `
            ${placeHeaderHTML({
                title: t('Marked for deletion'),
                meta: markedCount(items),
                actions: `<div class="wastebin-actions" id="wb-actions">
                    <button class="btn btn-sm" id="wb-restore">${selectedCount > 0 ? t('Restore {n}', { n: formatCount(selectedCount) }) : t('Restore all')}</button>
                    <button class="btn btn-sm btn-danger" id="wb-delete">${t('Delete {n} permanently…', { n: deleteCount })}</button>
                </div>`,
                lede: '<p class="place-lede">' + t('These photos are hidden from Folders and libraries. Nothing is removed from disk until you delete them here.') + '</p>',
            })}
            <div class="browse-bar"><span class="browse-bar-spacer"></span><div class="wastebin-select"></div></div>
            ${(this._lastFailures && this._lastFailures.length) ? `
            <div class="wastebin-failures">
                <strong>${this._lastFailures.length === 1 ? t('1 file could not be deleted') : t('{n} files could not be deleted', { n: formatCount(this._lastFailures.length) })}</strong>
                <ul>${this._lastFailures.map(f => `<li>${escapeHtml(f)}</li>`).join('')}</ul>
            </div>` : ''}
            ${this._emptiedHTML()}`;
        const actions = '';

        const gridItems = items.map(([path, entry], idx) => {
            const selectedClass = this.selected.has(path) ? ' selected' : '';
            const label = entry.label || entry.name;
            // A folder has no thumbnail, and a broken image icon would look
            // like a defect rather than a folder waiting to be deleted.
            if (entry.type === 'dir') {
                return `<div class="grid-item image-item wastebin-dir${selectedClass}" data-index="${idx}" data-path="${escapeHtml(path)}" data-type="image">
                    <div class="wastebin-dir-tile">
                        <svg width="40" height="34" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true"><path d="M1.5 4.5a1 1 0 0 1 1-1h3.5l1.5 1.5h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z"/></svg>
                    </div>
                    <div class="item-name">${escapeHtml(label)}</div>
                </div>`;
            }
            const thumbSrc = (entry.libID && entry.photoID)
                ? LibraryAPI.thumbURL(entry.libID, entry.photoID)
                : API.thumbnailURL(path, 200);
            return `<div class="grid-item image-item${selectedClass}" data-index="${idx}" data-path="${escapeHtml(path)}" data-type="image">
                <img src="${thumbSrc}" alt="${escapeHtml(label)}" loading="lazy" onload="this.classList.add('img-loaded')">
                <div class="item-name">${escapeHtml(label)}</div>
            </div>`;
        });

        containerEl.innerHTML = `<div class="browse-container"><div class="browse-header">${header}${actions}</div><div class="browse-content"><div class="grid">${gridItems.join('')}</div></div></div>`;

        const select = new SelectAll({
            onAll: () => { this.selectAll(); this.render(containerEl, onRefresh); },
            onNone: () => { this.selected.clear(); this.render(containerEl, onRefresh); },
        });
        select.update(selectedCount, items.length);
        containerEl.querySelector('.wastebin-select').appendChild(select.el);
        this._attachEmptied(containerEl, onRefresh);

        containerEl.querySelector('#wb-restore').addEventListener('click', () => {
            const paths = this.selected.size > 0 ? new Set(this.selected) : new Set(items.map(([path]) => path));
            this.restore(paths);
            this.selected.clear();
            this.render(containerEl, onRefresh);
        });

        containerEl.querySelector('#wb-delete').addEventListener('click', (e) => {
            const paths = this.selected.size > 0 ? new Set(this.selected) : new Set(items.map(([path]) => path));
            this._askDelete(containerEl, onRefresh, paths, e.currentTarget);
        });

        containerEl.querySelectorAll('[data-type="image"]').forEach(el => {
            el.addEventListener('click', (e) => {
                const path = el.dataset.path;
                const idx = parseInt(el.dataset.index);

                if (e.ctrlKey || e.metaKey) {
                    if (this.selected.has(path)) {
                        this.selected.delete(path);
                    } else {
                        this.selected.add(path);
                    }
                    this._lastClickedIndex = idx;
                } else if (e.shiftKey && this._lastClickedIndex >= 0) {
                    const start = Math.min(this._lastClickedIndex, idx);
                    const end = Math.max(this._lastClickedIndex, idx);
                    for (let i = start; i <= end; i++) {
                        this.selected.add(items[i][0]);
                    }
                } else {
                    this.selected.clear();
                    this.selected.add(path);
                    this._lastClickedIndex = idx;
                }

                this.render(containerEl, onRefresh);
            });
        });
    }
}


// goingPayload names the marked entries for the server the way each is deleted
// (_deleteOne): by library and ID, by absolute path, or by path in Folders.
function goingPayload(entries) {
    const going = { photos: [], paths: [], files: [] };
    for (const [path, item] of entries) {
        if (item?.byPath) going.paths.push(path);
        else if (item?.libID && item?.photoID) going.photos.push({ libID: item.libID, photoID: item.photoID });
        else if (!(item && 'diskPath' in item && item.diskPath === null)) going.files.push(item?.diskPath ?? path);
    }
    return going;
}

function galleriesQuestionHTML(galleries) {
    if (!galleries.length) return '';
    const rows = galleries.map(g => `<li>${escapeHtml(galleryTitle(g))} <span class="wastebin-gallery-count">${countText(g.files.length, 'photo')}</span></li>`).join('');
    return `<div class="wastebin-galleries">
        <p>${galleries.length === 1 ? t('In a published gallery, which has its own copies and keeps them unless you take them out:') : t('In published galleries, which have their own copies and keep them unless you take them out:')}</p>
        <ul>${rows}</ul>
    </div>`;
}

// markedCount says what is marked, as counts: photos, and folders when
// there are any.
function markedCount(items) {
    const dirs = items.filter(([, e]) => e.type === 'dir').length;
    const files = items.length - dirs;
    return [files ? countHTML(files, 'photo') : '', dirs ? countHTML(dirs, 'folder') : ''].filter(Boolean).join(' and ');
}

// "3 photos and 1 folder" — the question has to say what it is about to do,
// because a folder takes its contents with it.
function describeDeletion(total, dirs) {
    const files = total - dirs;
    const parts = [];
    if (files) parts.push(`${files} photo${files !== 1 ? 's' : ''}`);
    if (dirs) parts.push(`${dirs} folder${dirs !== 1 ? 's' : ''}`);
    return parts.join(' and ') || `${total} items`;
}


// folderOfDeleted says which folder a deleted photo was in, relative to the
// boundary, or null for a deleted folder or one outside it. A library
// answers with the absolute path it deleted; Folders with the path given.
function folderOfDeleted(file, item, result) {
    if (item?.type === 'dir') return null;
    if (result.file?.startsWith('/')) return absPathRelativeToBoundary(dirOf(result.file), App.config?.boundary) || null;
    return dirOf(item?.diskPath ?? file) || null;
}

// emptiedFolders asks which of the folders are empty now. Asking is a
// courtesy: when it fails, nothing is offered.
async function emptiedFolders(folders) {
    if (!folders.length) return [];
    try {
        return await API.emptiedFolders(folders);
    } catch {
        return [];
    }
}

// removeEmptied removes the folders and returns those it could not, with why.
async function removeEmptied(folders) {
    try {
        const resp = await API.removeEmptyFolders(folders);
        return resp.results.filter(r => !r.success);
    } catch (err) {
        return folders.map(f => ({ file: f, error: err.message.trim() }));
    }
}
