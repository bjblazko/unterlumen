// viewer-file-change.js — what the viewer does when it changes the file of
// the photo on screen: find that file, turn the photo (ADR-0065), and show
// it anew afterwards — here and in every thumbnail of it in the page. Crop
// uses the same finding and showing.

class ViewerFileChange {
    constructor(viewer) {
        this._viewer = viewer;
        this._rotating = false;
    }

    // When the file of the photo on screen was changed here, or null.
    changedAt() {
        return ViewerFileChange.changedAt.get(this._viewer.currentPath) ?? null;
    }

    // The photo on screen as a path under the browse boundary, which the
    // APIs that change a file take. A library photo's key is not one: its
    // file is looked up. null, said in a toast, when there is none.
    async path() {
        const v = this._viewer;
        const ref = v._menu._libraryRef(v.currentPath);
        if (!ref) return v.currentPath;
        const photo = await readLibraryPhoto(ref);
        if (!photo) return null;
        const rel = App._boundaryPaths([photo.path], null);
        if (!rel) { App._outsideBoundary(); return null; }
        return rel[0];
    }

    // showChanged shows the photo on screen anew after its file changed: the
    // full-size photo, bypassing the stored preview, and every thumbnail of
    // it in the page — the film strip's, and the tiles of the place below,
    // which a browser would otherwise take from its memory for as long as
    // the page is open, however the server answers.
    showChanged() {
        const v = this._viewer;
        const at = Date.now();
        ViewerFileChange.changedAt.set(v.currentPath, at);
        for (const img of document.querySelectorAll('img')) {
            const src = img.getAttribute('src') || '';
            if (this._marks().some(m => `${src}&`.includes(`${m}&`) || `${src}?`.includes(`${m}?`))) {
                img.src = withChangeMark(src.replace(/[?&]t=\d+$/, ''), at);
            }
        }
        const strip = v.filmStripEl?.children[v.currentIndex]?.querySelector('img');
        if (strip) strip.src = withChangeMark(v._thumbURLFn(v.currentPath), at);
    }

    // What every thumbnail address of the photo on screen contains.
    _marks() {
        const v = this._viewer;
        const ref = v._menu._libraryRef(v.currentPath);
        return ref
            ? [`/api/library/${ref.lib}/thumb/${ref.id}`]
            : [new URLSearchParams({ path: v.currentPath }).toString()];
    }

    /* --- Turning (ADR-0065) --- */

    canRotate() {
        return !this._viewer._readOnly && !isVideoName(this._viewer.currentPath);
    }

    // rotate turns the photo on screen clockwise by quarters: 1 right,
    // 2 upside down, 3 left. A JPEG only changes its orientation; other
    // formats are written anew, a HEIF only where sips is (macOS).
    async rotate(quarters) {
        if (!this.canRotate() || this._rotating) return;
        const why = this.rotateUnavailable();
        if (why) { App.showToast(why); return; }
        this._rotating = true;
        try {
            const file = await this.path();
            if (!file) return;
            await App.whileSlow(t('Turning the photo…'), () => API.rotate(file, quarters));
            this.showChanged();
            this._viewer.render();
        } catch (err) {
            App.showToast(t('The photo could not be turned: {err}', { err: err.message }));
        } finally {
            this._rotating = false;
        }
    }

    // Why the photo on screen cannot be turned here, or null.
    rotateUnavailable() {
        if (/\.(heic|heif|hif)$/i.test(this._viewer.currentPath) && !App.toolsStatus?.sips?.available) {
            return t('A HEIF photo can only be turned on a Mac: writing HEIF takes macOS\'s sips.');
        }
        return null;
    }
}

// The photos whose files were changed in this page — a crop, a turn — by
// viewer key, with when. Kept across viewers, since the browser keeps the
// pictures it showed for as long as the page is open.
ViewerFileChange.changedAt = new Map();

// withChangeMark makes url a new address for the picture as it is after a
// change at time at; null leaves it as it is.
function withChangeMark(url, at) {
    if (!at) return url;
    return `${url}${url.includes('?') ? '&' : '?'}t=${at}`;
}
