// LibraryAPI — the /api/library/* calls: libraries, photos, filters, jobs.

const LibraryAPI = {
    async list() {
        const r = await fetch('/api/library/');
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    async create(name, description, sourcePath, keywordLanguage) {
        const r = await fetch('/api/library/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, description, sourcePath, keywordLanguage }),
        });
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    async get(id) {
        const r = await fetch(`/api/library/${id}`);
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    async delete(id) {
        const r = await fetch(`/api/library/${id}`, { method: 'DELETE' });
        if (!r.ok) throw new Error(serverText(await r.text()));
    },
    async update(id, name, description, keywordLanguage) {
        const r = await fetch(`/api/library/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, description, keywordLanguage })
        });
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    // Sharing a library between installations (ADR-0047): its marker, which
    // a folder may carry, and joining the library another installation shares.
    async marker(sourcePath) {
        const r = await fetch(`/api/library/marker?${new URLSearchParams({ path: sourcePath })}`);
        if (!r.ok) return { marker: null };
        return r.json();
    },
    async setShared(id, shared) {
        const r = await fetch(`/api/library/${id}/share`, { method: shared ? 'PUT' : 'DELETE' });
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    async join(id) {
        const r = await fetch(`/api/library/${id}/join`, { method: 'POST' });
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    async setOrder(ids) {
        const r = await fetch('/api/library-order', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order: ids })
        });
        if (!r.ok) throw new Error(serverText(await r.text()));
    },
    async getSettings() {
        const r = await fetch('/api/settings');
        if (!r.ok) return {};
        return r.json();
    },
    async patchSettings(patch) {
        const r = await fetch('/api/settings', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patch)
        });
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    async photos(id, { q = '', offset = 0, limit = 100, ...filters } = {}) {
        const params = new URLSearchParams({ offset, limit });
        if (q) params.set('q', q);
        for (const [k, v] of Object.entries(filters)) params.set(k, v);
        const r = await fetch(`/api/library/${id}/photos?${params}`);
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    async exifRanges(id) {
        const r = await fetch(`/api/library/${id}/exif-ranges`);
        if (!r.ok) return {};
        return r.json();
    },
    async globalExifRanges(ids) {
        const params = ids ? `?ids=${ids}` : '';
        const r = await fetch(`/api/library/exif-ranges${params}`);
        if (!r.ok) return {};
        return r.json();
    },
    async exifValues(field, ids) {
        const params = new URLSearchParams({ field });
        if (ids) params.set('ids', ids);
        const r = await fetch(`/api/library/exif-values?${params}`);
        if (!r.ok) return [];
        return r.json();
    },
    async metaKeys(ids) {
        const params = ids ? `?ids=${ids}` : '';
        const r = await fetch(`/api/library/meta-keys${params}`);
        if (!r.ok) return [];
        return r.json();
    },
    async metaValues(key, ids) {
        const params = new URLSearchParams({ key });
        if (ids) params.set('ids', ids);
        const r = await fetch(`/api/library/meta-values?${params}`);
        if (!r.ok) return [];
        return r.json();
    },
    async albumTitles(ids) {
        const params = ids ? `?ids=${ids}` : '';
        const r = await fetch(`/api/library/album-titles${params}`);
        if (!r.ok) return [];
        return r.json();
    },
    async personNames(ids) {
        const params = ids ? `?ids=${ids}` : '';
        const r = await fetch(`/api/library/person-names${params}`);
        if (!r.ok) return [];
        return r.json();
    },
    // The things found in the libraries ids, with their photos (ADR-0054).
    async thingTotals(ids) {
        const params = ids ? `?ids=${ids}` : '';
        const r = await fetch(`/api/library/things${params}`);
        if (!r.ok) return [];
        return r.json();
    },
    async exifFields(ids) {
        const params = ids ? `?ids=${ids}` : '';
        const r = await fetch(`/api/library/exif-fields${params}`);
        if (!r.ok) return [];
        return r.json();
    },
    // scope: [key, value] pairs of the shared filter (ADR-0050), which
    // repeat a key for several cameras or lenses.
    async search({ ids, limit = 100, offset = 0, scope = [], ...rest } = {}) {
        const params = new URLSearchParams({ limit, offset });
        if (ids) params.set('ids', ids);
        for (const [k, v] of Object.entries(rest)) {
            if (Array.isArray(v)) v.forEach(x => params.append(k, x)); else params.set(k, v);
        }
        for (const [k, v] of scope) params.append(k, v);
        const r = await fetch(`/api/library/search?${params}`);
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    async statistics(ids) {
        const params = ids?.length ? `?ids=${ids.join(',')}` : '';
        const r = await fetch(`/api/library/statistics${params}`);
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    // Deletes the one file at an absolute path the library holds, with its
    // sidecar; a copy elsewhere stays in the index.
    async deleteFile(libID, path) {
        const r = await fetch(`/api/library/${libID}/file?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    // The duplicates in all libraries (ADR-0059): { groups: [{ kind,
    // files: [{ path, name, ext, size, width, height, photoID, libraries,
    // relation }] }], unanalysed }.
    async duplicates() {
        const r = await fetch('/api/library/duplicates');
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    async deletePhoto(libID, photoID) {
        const r = await fetch(`/api/library/${libID}/photo/${photoID}`, { method: 'DELETE' });
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    // Every located photo of every library: { libraries: [{ id, points:
    // [[photoID, lat, lon, taken, filename], …] }] } (ADR-0039).
    async geo(query = '') {
        const r = await fetch(query ? `/api/library/geo?${query}` : '/api/library/geo');
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    thumbURL(libID, photoID) {
        return `/api/library/${libID}/thumb/${photoID}`;
    },
    photoURL(libID, photoID) {
        return `/api/library/${libID}/photo/${photoID}`;
    },

    clipURL(libID, photoID) {
        return `/api/library/${libID}/photo/${photoID}/clip`;
    },

    liveURL(libID, photoID) {
        return `/api/library/${libID}/photo/${photoID}/live`;
    },
    async photoIDByPath(libID, relPath) {
        const r = await fetch(`/api/library/${libID}/photo-id-by-path?path=${encodeURIComponent(relPath)}`);
        if (!r.ok) return null;
        const { photoID } = await r.json();
        return photoID;
    },
    async getMeta(libID, photoID) {
        const r = await fetch(`/api/library/${libID}/photo/${photoID}/meta`);
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    async buildDownload(libID, { photoIDs, channel, recordXMP }) {
        const r = await fetch(`/api/library/${libID}/build-download`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ photoIDs, channel, recordXMP }),
        });
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.blob();
    },
    async collect(libID, slug, { photoIDs, draftID, postID, title, unlisted, account }) {
        const r = await fetch(`/api/library/${libID}/channels/${slug}/drafts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ photoIDs, draftID, postID, title, unlisted, account }),
        });
        if (!r.ok) throw new Error(serverText(await r.text()));
        return r.json();
    },
    async upsertMeta(libID, photoID, key, value) {
        const r = await fetch(`/api/library/${libID}/photo/${photoID}/meta`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ key, value }),
        });
        if (!r.ok) throw new Error(serverText(await r.text()));
    },
    async deleteMeta(libID, photoID, key) {
        const r = await fetch(`/api/library/${libID}/photo/${photoID}/meta?key=${encodeURIComponent(key)}`, {
            method: 'DELETE',
        });
        if (!r.ok) throw new Error(serverText(await r.text()));
    },
    reindex(id, onProgress, subfolder) { return LibraryAPI._libraryJob(id, 'reindex', onProgress, subfolder); },
    cleanup(id, onProgress, subfolder) { return LibraryAPI._libraryJob(id, 'cleanup', onProgress, subfolder); },
    regenMissingPreviews(id, onProgress, subfolder) { return LibraryAPI._libraryJob(id, 'regen-previews-missing', onProgress, subfolder); },
    rebuildAllPreviews(id, onProgress, subfolder) { return LibraryAPI._libraryJob(id, 'regen-previews-all', onProgress, subfolder); },
    analyseAgain(id, onProgress, subfolder) { return LibraryAPI._libraryJob(id, 'analyse', onProgress, subfolder); },
    scanNew(id, onProgress, subfolder, signal) { return LibraryAPI._libraryJob(id, 'scan-new', onProgress, subfolder, signal); },
    // The jobs that make the index match its folder: new photos added, those
    // whose files are gone dropped (a photo moved or renamed inside keeps
    // what is known of it), missing previews made. Each with its words.
    matchSteps() {
        return [['scanNew', t('Scanning')], ['cleanup', t('Checking for photos that are gone')], ['regenMissingPreviews', t('Making missing previews')]];
    },
    // matchFolder runs matchSteps one after the other, for the library or
    // one of its folders. Each progress event carries its job's words as
    // step; only the last job's end is finished, and a failed job ends it.
    async matchFolder(id, onProgress, subfolder) {
        const steps = LibraryAPI.matchSteps();
        for (const [i, [job, step]] of steps.entries()) {
            const last = i === steps.length - 1;
            let failed = false;
            await LibraryAPI[job](id, (p) => {
                if (p.error) failed = true;
                if (p.finished && !p.error && !last) return;
                onProgress({ ...p, step });
            }, subfolder);
            if (failed) return;
        }
    },
    // _libraryJob starts a job on a library, or on one of its folders, and
    // reports each progress event. It resolves when the job says it finished
    // or the stream ends — or when signal ends the watching: the job itself
    // goes on on the server.
    _libraryJob(id, action, onProgress, subfolder, signal) {
        return new Promise((resolve, reject) => {
            const url = subfolder
                ? `/api/library/${id}/${action}?subfolder=${encodeURIComponent(subfolder)}`
                : `/api/library/${id}/${action}`;
            fetch(url, { method: 'POST', signal })
                .then(async r => {
                    if (!r.ok) { reject(new Error(serverText(await r.text()))); return; }
                    await readEventStream(r, (p) => {
                        onProgress(p);
                        return !!p.finished;
                    });
                    resolve();
                })
                .catch(err => { if (err.name === 'AbortError') resolve(); else reject(err); });
        });
    },
};
