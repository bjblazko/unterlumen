// Single image viewer

class Viewer {
    constructor(container, options = {}) {
        this.container = container;
        this.images = [];
        this.currentIndex = 0;
        this.currentPath = '';
        this.onClose = null;
        this.onDelete = null;
        this.keyHandler = this.handleKey.bind(this);
        this.infoPanel = null;
        this.filmStripVisible = false;
        this.filmStripEl = null;
        this._filmstripLoaded = false;
        this._imageURLFn = options.imageURLFn || ((p) => API.imageURL(p));
        this._thumbURLFn = options.thumbURLFn || ((p) => API.thumbnailURL(p, 80));
        // A library photo's stored preview (1200 px), shown at once while the
        // full-size photo is prepared — a HEIF takes seconds to convert on a
        // NAS. Returns null where there is none (Folders).
        this._previewURLFn = options.previewURLFn || (() => null);
        // The clip of a Live Photo, or null (ADR-0058).
        this._liveURLFn = options.liveURLFn || (() => null);
        this._fullLoader = null;
        this._infoLoadFn = options.infoLoadFn || ((p, ip) => ip.loadInfo(p));
        // Read-only: photos seen from somewhere that is not their folder (the
        // map) can be looked at, not cropped or marked for deletion.
        this._readOnly = !!options.readOnly;
        // The ⋯ menu: what the overview does to a selection, for this photo.
        this._menu = new ViewerMenu(this, options.libraryRef);
        this._cropTool = null;
        this._cropKeyHandler = null;
        this._faceTool = null;
        this._zoomTool = null;
        this._enteredFullscreen = false;
        this._onFullscreenChange = () => this._updateFullscreenButton();
    }

    open(imagePath, imageList) {
        this.images = imageList || [imagePath];
        this.currentIndex = this.images.indexOf(imagePath);
        if (this.currentIndex < 0) this.currentIndex = 0;
        this.currentPath = this.images[this.currentIndex];
        this._controlsShown = false;

        this.infoPanel = new InfoPanel(document.createElement('div'));
        // However the panel is opened — I, its own button, the phone's Info —
        // it shows the photo on screen. Only I used to load it, so the button
        // opened an empty panel.
        this.infoPanel.onToggle = () => {
            if (this.infoPanel?.expanded) this._infoLoadFn(this.currentPath, this.infoPanel);
        };
        // A library photo's People section marks a face that was not found
        // here, on the photo.
        this.infoPanel.onMarkFace = (ref, faces, names) => this._enterFaceMode(ref, faces, names);
        this.buildFilmStrip();

        document.addEventListener('keydown', this.keyHandler);
        document.addEventListener('fullscreenchange', this._onFullscreenChange);
        this.render();
        this._prefetch(2);
    }

    close() {
        // Clean up crop mode without triggering a re-render that's about to be discarded
        if (this._cropKeyHandler) {
            document.removeEventListener('keydown', this._cropKeyHandler);
            this._cropKeyHandler = null;
        }
        if (this._cropTool) {
            this._cropTool.destroy();
            this._cropTool = null;
        }
        this._leaveFaceTool();
        if (this._zoomTool) { this._zoomTool.destroy(); this._zoomTool = null; }
        this._menu.menu.close({ refocus: false });
        this._stopFullLoad();
        document.removeEventListener('keydown', this.keyHandler);
        document.removeEventListener('fullscreenchange', this._onFullscreenChange);
        // Full screen entered here was for the photo; one the person chose
        // elsewhere stays.
        if (this._enteredFullscreen) Fullscreen.exit();
        this._enteredFullscreen = false;
        this.infoPanel = null;
        this.filmStripEl = null;
        this._filmstripLoaded = false;
        if (this.onClose) this.onClose();
    }

    buildFilmStrip() {
        const strip = document.createElement('div');
        strip.className = 'viewer-filmstrip';
        strip.style.display = 'none';
        this.images.forEach((path, i) => {
            const thumb = document.createElement('div');
            thumb.className = 'filmstrip-thumb';
            thumb.dataset.index = i;
            strip.appendChild(thumb);
        });
        strip.addEventListener('click', (e) => {
            const thumb = e.target.closest('.filmstrip-thumb');
            if (!thumb) return;
            const idx = parseInt(thumb.dataset.index, 10);
            if (isNaN(idx) || idx < 0 || idx >= this.images.length) return;
            this.currentIndex = idx;
            this.currentPath = this.images[this.currentIndex];
            this.render();
            this.updateFilmStrip();
            if (this.infoPanel && this.infoPanel.expanded) {
                this._infoLoadFn(this.currentPath, this.infoPanel);
            }
        });
        this.filmStripEl = strip;
    }

    updateFilmStrip(instant) {
        if (!this.filmStripEl) return;
        this.filmStripEl.style.display = this.filmStripVisible ? 'flex' : 'none';
        if (this.filmStripVisible) this._ensureFilmStripLoaded();
        const thumbs = this.filmStripEl.children;
        for (let i = 0; i < thumbs.length; i++) {
            thumbs[i].classList.toggle('filmstrip-active', i === this.currentIndex);
        }
        if (this.filmStripVisible) {
            const active = this.filmStripEl.querySelector('.filmstrip-active');
            if (active) {
                active.scrollIntoView({ inline: 'center', block: 'nearest', behavior: instant ? 'instant' : 'smooth' });
            }
        }
    }

    _ensureFilmStripLoaded() {
        if (this._filmstripLoaded || !this.filmStripEl) return;
        this._filmstripLoaded = true;
        this.images.forEach((path, i) => {
            const thumb = this.filmStripEl.children[i];
            if (!thumb || thumb.querySelector('img')) return;
            const img = document.createElement('img');
            img.src = this._thumbURLFn(path);
            img.loading = 'lazy';
            img.decoding = 'async';
            img.fetchPriority = 'low';
            thumb.appendChild(img);
        });
    }

    navigate(delta) {
        const newIndex = this.currentIndex + delta;
        if (newIndex < 0 || newIndex >= this.images.length) return;
        this.currentIndex = newIndex;
        this.currentPath = this.images[this.currentIndex];
        this.render();
        this.updateFilmStrip();
        if (this.infoPanel && this.infoPanel.expanded) {
            this._infoLoadFn(this.currentPath, this.infoPanel);
        }
        this._prefetch(2);
    }

    /* --- Rating (ADR-0060) --- */

    // _loadRating reads the stars of the photo on screen, and where its file
    // is, and shows them in the toolbar.
    async _loadRating() {
        const path = this.currentPath;
        const ref = this._menu._libraryRef(path);
        this._rating = null; // until this photo's is known, a key rates nothing
        let info;
        try {
            info = ref ? await fetch(`/api/library/${ref.lib}/photo/${ref.id}/info`).then(r => r.ok ? r.json() : Promise.reject(new Error(r.statusText)))
                : await API.info(path);
        } catch { return; }
        if (path !== this.currentPath) return;
        this._rating = {
            key: ref ? `lib:${ref.lib}:${ref.id}` : path,
            files: ref ? App._boundaryPaths([info.path], null) : [path],
        };
        this._showRating(Rating.of(info.exif?.tags?.Rating));
    }

    _showRating(n) {
        const el = this.container.querySelector('.viewer-rating');
        if (!el) return;
        el.innerHTML = Rating.controlHTML(n);
        Rating.wire(el, (stars) => this.rate(stars));
    }

    // rate gives the photo on screen n stars, 0 for none.
    async rate(n) {
        const r = this._rating;
        if (!r || this.currentPath === null) return;
        if (!r.files) { App._outsideBoundary(); return; }
        if (!(await Rating.rate(r.files, n)).length) return;
        this._showRating(n);
        if (this.infoPanel?.currentPath === r.key) this.infoPanel.ratingChanged(n);
        App.ratedInPanel(r.key, n);
    }

    // reloadInfo reads the photo's info again after it changed on disk.
    reloadInfo() {
        if (!this.infoPanel?.expanded) return;
        this.infoPanel.currentPath = null;
        this.infoPanel.data = null;
        this._infoLoadFn(this.currentPath, this.infoPanel);
    }

    toggleInfo() {
        this.infoPanel?.toggle();
    }

    // Horizontal swipe moves through the photos; vertical is left to the page
    // so the info sheet can still be scrolled. A zoomed-in photo is being
    // panned, not flicked through, so swiping is off then.
    _attachSwipe(el) {
        if (!el) return;
        let startX = 0, startY = 0, tracking = false;
        el.addEventListener('touchstart', (e) => {
            if (e.touches.length !== 1) { tracking = false; return; }
            if (this._zoomTool && this._zoomTool.getCurrentLevel() !== 'fit') { tracking = false; return; }
            tracking = true;
            startX = e.touches[0].clientX;
            startY = e.touches[0].clientY;
        }, { passive: true });
        el.addEventListener('touchend', (e) => {
            if (!tracking) return;
            tracking = false;
            const touch = e.changedTouches[0];
            const dx = touch.clientX - startX;
            const dy = touch.clientY - startY;
            if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && !e.target.closest('button, a')) {
                this._toggleControls();
                return;
            }
            if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
            this.navigate(dx < 0 ? 1 : -1);
        }, { passive: true });
    }

    // A phone on its side shows the photo alone; a tap brings the toolbar
    // and the arrows over it and the next tap takes them away. The choice
    // lasts while the viewer is open, from photo to photo. Upright the
    // toolbar always stands, so the class has no effect there.
    _toggleControls() {
        this._controlsShown = !this._controlsShown;
        this.container.querySelector('.viewer')?.classList.toggle('viewer--controls', this._controlsShown);
    }

    markCurrentForDeletion() {
        if (this.onDelete) this.onDelete(this.currentPath);

        // Remove corresponding filmstrip thumb and re-index
        if (this.filmStripEl) {
            const thumbs = this.filmStripEl.children;
            if (thumbs[this.currentIndex]) {
                thumbs[this.currentIndex].remove();
            }
            for (let i = 0; i < this.filmStripEl.children.length; i++) {
                this.filmStripEl.children[i].dataset.index = i;
            }
        }

        // Remove from image list
        this.images.splice(this.currentIndex, 1);

        if (this.images.length === 0) {
            this.close();
            return;
        }

        // Adjust index if we were at the end
        if (this.currentIndex >= this.images.length) {
            this.currentIndex = this.images.length - 1;
        }
        this.currentPath = this.images[this.currentIndex];
        this.render();
        this.updateFilmStrip();
        if (this.infoPanel && this.infoPanel.expanded) {
            this._infoLoadFn(this.currentPath, this.infoPanel);
        }
    }

    handleKey(e) {
        if (this._cropTool || this._faceTool) return; // crop and face marking have their own key handlers
        // A dialog or the menu opened from here has the keys while it is open.
        if (document.querySelector('.dialog-scrim, .keyboard-owner')) return;
        // Typing in a field of the info panel — a face's name — is typing:
        // I, F, H and the arrows stay letters, Backspace does not mark the
        // photo, and Escape leaves the field rather than the photo.
        if (App.keyboard._isInputFocused(e)) {
            if (e.key === 'Escape') { e.preventDefault(); App.keyboard._leaveField(); }
            return;
        }
        switch (e.key) {
            case 'ArrowLeft':
                e.preventDefault();
                this.navigate(-1);
                break;
            case 'ArrowRight':
                e.preventDefault();
                this.navigate(1);
                break;
            case 'Escape':
                e.preventDefault();
                this.close();
                break;
            case ' ':
                if (ViewerVideo.toggle(this.container)) e.preventDefault();
                break;
            case 'Backspace':
            case 'Delete':
                if (this._readOnly) break;
                e.preventDefault();
                this.markCurrentForDeletion();
                break;
            case 'i':
            case 'I':
                e.preventDefault();
                this.toggleInfo();
                break;
            case '0': case '1': case '2': case '3': case '4': case '5':
                if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) break;
                e.preventDefault();
                if (!e.repeat) this.rate(Number(e.key));
                break;
            case 'f':
            case 'F':
                e.preventDefault();
                this.filmStripVisible = !this.filmStripVisible;
                this.updateFilmStrip();
                break;
            case 'h':
            case 'H':
                e.preventDefault();
                App.toggleUIVisibility();
                break;
            case 'r':
            case 'R':
                if (e.metaKey || e.ctrlKey || e.altKey || !this.canRotate()) break;
                e.preventDefault();
                if (!e.repeat) this.rotate(e.shiftKey ? 3 : 1);
                break;
        }
    }

    render() {
        if (this._zoomTool) { this._zoomTool.destroy(); this._zoomTool = null; }
        this._stopFullLoad();

        const filename = this.currentPath.split('/').pop();
        const counter = `${this.currentIndex + 1} / ${this.images.length}`;
        const hasPrev = this.currentIndex > 0;
        const hasNext = this.currentIndex < this.images.length - 1;
        const infoActive = this.infoPanel && this.infoPanel.expanded;
        // After a crop or a turn the stored preview is stale; go straight to the photo.
        const preview = this._changedAt() ? null : this._previewURLFn(this.currentPath);
        // A video is played, never cropped or zoomed (ADR-0058).
        const video = isVideoName(this.currentPath);
        const liveURL = video ? null : this._liveURLFn(this.currentPath);
        const media = video
            ? viewerVideoHTML(this._currentImageURL(), preview || API.thumbnailURL(this.currentPath, 1024), filename)
            : `<img src="${preview || this._currentImageURL()}" alt="${escapeHtml(filename)}" loading="eager" fetchpriority="high">`;

        this.container.innerHTML = `
            <div class="viewer${this._controlsShown ? ' viewer--controls' : ''}">
                <div class="viewer-toolbar">
                    <div class="viewer-group viewer-group-start">
                        <button class="btn viewer-back" title="${t('Back (Esc)')}"><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 2 4 7 9 12"/></svg> ${t('Back')}</button>
                        <span class="viewer-filename">${escapeHtml(filename)}</span>
                        <span class="viewer-counter">${counter}</span>
                    </div>
                    <div class="viewer-zoom-group desk-only"${video ? ' hidden' : ''}>
                        <button class="btn viewer-zoom-out" title="${t('Zoom out')}" aria-label="${t('Zoom out')}"><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" aria-hidden="true"><circle cx="5.5" cy="5.5" r="4"/><line x1="3.5" y1="5.5" x2="7.5" y2="5.5"/><line x1="8.6" y1="8.6" x2="12" y2="12"/></svg></button>
                        <select class="viewer-zoom-select" title="${t('Zoom level')}" aria-label="${t('Zoom level')}">
                            ${['fit', 5, 10, 15, 25, 50, 75, 100, 150, 200, 300, 400].map(v => `<option value="${v}">${v === 'fit' ? 'Fit' : `${v}%`}</option>`).join('')}
                        </select>
                        <button class="btn viewer-zoom-in" title="${t('Zoom in')}" aria-label="${t('Zoom in')}"><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" aria-hidden="true"><circle cx="5.5" cy="5.5" r="4"/><line x1="3.5" y1="5.5" x2="7.5" y2="5.5"/><line x1="5.5" y1="3.5" x2="5.5" y2="7.5"/><line x1="8.6" y1="8.6" x2="12" y2="12"/></svg></button>
                    </div>
                    <div class="viewer-group viewer-group-end">
                        ${liveURL ? `<button class="btn viewer-live-btn" title="${t('Play the Live Photo')}">${t('Live')}</button>` : ''}
                        ${this._readOnly ? '' : `${video ? '' : `<button class="btn viewer-crop-btn desk-only" title="${preview ? t('Crop works on the full-size photo, which is still being prepared') : t('Crop')}" ${preview ? 'disabled' : ''}>${t('Crop')}</button>`}
                        <button class="btn viewer-delete desk-only" title="${t('Mark for deletion (Delete)')}">${t('Mark for deletion')}</button>`}
                        ${Fullscreen.available() ? '<button class="btn viewer-fullscreen-btn phone-only"></button>' : ''}
                        <a class="btn viewer-download-btn phone-only" href="${escapeHtml(this._downloadURL())}" download title="${t('Download the original file')}" aria-label="${t('Download the original file')}"><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 1.5v8M3.5 6 7 9.5 10.5 6M2 12.5h10"/></svg></a>
                        <button class="btn viewer-info-btn phone-only" title="${t('Photo info')}">${t('Info')}</button>
                        <span class="viewer-rating desk-only"></span>
                        <div class="viewer-menu-wrap desk-only"></div>
                    </div>
                </div>
                <div class="viewer-content">
                    <div class="viewer-body${video ? ' viewer-body--video' : ''}">
                        <button class="btn viewer-prev ${hasPrev ? '' : 'disabled'}" title="${t('Previous (←)')}" ${hasPrev ? '' : 'disabled'}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 4 7 12 15 20"/></svg></button>
                        <div class="viewer-image-container">
                            ${media}
                        </div>
                        <button class="btn viewer-next ${hasNext ? '' : 'disabled'}" title="${t('Next (→)')}" ${hasNext ? '' : 'disabled'}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 4 17 12 9 20"/></svg></button>
                    </div>
                    <div class="viewer-info-container"></div>
                </div>
            </div>
        `;

        this.container.querySelector('.viewer-back').addEventListener('click', () => this.close());
        this.container.querySelector('.viewer-info-btn')?.addEventListener('click', () => this.toggleInfo());
        this.container.querySelector('.viewer-fullscreen-btn')?.addEventListener('click', () => this._toggleFullscreen());
        this._updateFullscreenButton();

        const containerEl = this.container.querySelector('.viewer-image-container');
        if (video) ViewerVideo.watch(containerEl.querySelector('video'), containerEl, this._downloadURL());
        else this._showImage(containerEl, preview);
        this.container.querySelector('.viewer-live-btn')?.addEventListener('click', () => ViewerVideo.playLive(containerEl, liveURL));


        this.container.querySelector('.viewer-menu-wrap').appendChild(this._menu.menu.button);
        this._loadRating();
        this.container.querySelector('.viewer-crop-btn')?.addEventListener('click', () => this._enterCropMode());
        this.container.querySelector('.viewer-delete')?.addEventListener('click', () => this.markCurrentForDeletion());
        const prevBtn = this.container.querySelector('.viewer-prev');
        const nextBtn = this.container.querySelector('.viewer-next');
        if (hasPrev) prevBtn.addEventListener('click', () => this.navigate(-1));
        if (hasNext) nextBtn.addEventListener('click', () => this.navigate(1));

        this._attachSwipe(this.container.querySelector('.viewer-body'));

        // Re-append persistent film strip element
        if (this.filmStripEl) {
            this.container.querySelector('.viewer').appendChild(this.filmStripEl);
            this.updateFilmStrip(true);
        }


        if (this.infoPanel) {
            this.infoPanel.container = this.container.querySelector('.viewer-info-container');
            this.infoPanel.render();
            if (this.infoPanel.expanded && !this.infoPanel.data && !this.infoPanel.loading && !this.infoPanel.error) {
                this._infoLoadFn(this.currentPath, this.infoPanel);
            }
        }
    }

    // _showImage puts the photo on screen with its zoom: the preview first
    // where there is one.
    _showImage(containerEl, preview) {
        const imgEl = containerEl.querySelector('img');
        this._zoomTool = new ZoomTool(imgEl, containerEl);
        this._zoomTool._onchange = () => this._updateZoomUI();
        if (preview) this._swapInFullImage(imgEl, containerEl);
        else this._watchImageLoad(imgEl, containerEl);
        this.container.querySelector('.viewer-zoom-out').addEventListener('click', () => this._zoomTool.zoomOut());
        this.container.querySelector('.viewer-zoom-in').addEventListener('click', () => this._zoomTool.zoomIn());
        this.container.querySelector('.viewer-zoom-select').addEventListener('change', (e) => {
            const v = e.target.value;
            this._zoomTool.setLevel(v === 'fit' ? 'fit' : parseInt(v, 10));
        });
    }

    _updateZoomUI() {
        if (!this._zoomTool) return;
        const level  = this._zoomTool.getCurrentLevel();
        const select = this.container.querySelector('.viewer-zoom-select');
        const outBtn = this.container.querySelector('.viewer-zoom-out');
        const inBtn  = this.container.querySelector('.viewer-zoom-in');
        if (select) select.value = String(level);
        if (outBtn) outBtn.disabled = this._zoomTool.isAtMin();
        if (inBtn)  inBtn.disabled  = this._zoomTool.isAtMax();
    }

    // A large HEIC or RAW takes a moment to convert. A quick load shows
    // nothing; a slow one says what it is doing, a failed one says so.
    _watchImageLoad(imgEl, containerEl, words = {
        busy: t('Preparing the photo…'),
        failed: t('This photo could not be shown. The file may be damaged or in a format this installation cannot convert.'),
    }) {
        if (imgEl.complete && imgEl.naturalWidth) return;
        const host = document.createElement('div');
        host.className = 'viewer-activity';
        containerEl.appendChild(host);
        const activity = Activity.in(host, words.busy);
        imgEl.addEventListener('load', () => host.remove(), { once: true });
        imgEl.addEventListener('error', () => activity.fail(words.failed), { once: true });
    }

    // The preview is on screen; the full-size photo replaces it once it has
    // arrived, unless the viewer has moved on. Moving on cancels the request.
    _swapInFullImage(imgEl, containerEl) {
        this._stopFullLoad();
        const path = this.currentPath;
        const full = new Image();
        this._fullLoader = full;
        this._watchImageLoad(full, containerEl, {
            busy: t('Preparing the full-size photo…'),
            failed: t('The full-size photo could not be prepared; this is its preview. The file may be damaged or in a format this installation cannot convert.'),
        });
        full.addEventListener('load', () => {
            if (this._fullLoader !== full || this.currentPath !== path) return;
            this._fullLoader = null;
            imgEl.src = full.src;
            const crop = this.container.querySelector('.viewer-crop-btn');
            if (crop) { crop.disabled = false; crop.title = t('Crop'); }
        }, { once: true });
        full.src = this._currentImageURL();
    }

    _stopFullLoad() {
        if (this._fullLoader) this._fullLoader.src = '';
        this._fullLoader = null;
    }

    _currentImageURL() {
        return withChangeMark(this._imageURLFn(this.currentPath), this._changedAt());
    }

    // The next photos, ahead of time (ADR-0022): their previews, and the
    // full-size photo only where the server has it ready. X-Prefetch tells it
    // not to convert a HEIF for a photo that may be skipped — two conversions
    // at once pushed the NAS into swap.
    _prefetch(ahead = 2) {
        this._prefetchCache = [];
        for (let i = 1; i <= ahead; i++) {
            const idx = this.currentIndex + i;
            if (idx >= this.images.length) break;
            const path = this.images[idx];
            if (isVideoName(path)) continue; // a video is fetched as it plays
            const preview = this._previewURLFn(path);
            if (preview) {
                const img = new Image();
                img.src = preview;
                this._prefetchCache.push(img);
            }
            fetch(this._imageURLFn(path), { headers: { 'X-Prefetch': '1' } })
                .then(r => r.blob()).catch(() => {});
        }
    }

    async _toggleFullscreen() {
        if (Fullscreen.active()) {
            Fullscreen.exit();
            this._enteredFullscreen = false;
        } else {
            this._enteredFullscreen = await Fullscreen.enter();
        }
    }

    // One button, two states: the icon and the name say what a press does.
    // The file as it is on disk, under its own name: the image routes serve
    // it untouched with ?download=1, even a HEIF shown here as JPEG.
    // The film strip, full screen and the download of the original are in
    // the ⋯ menu on a computer; their keys stay.
    setFilmStrip(on) {
        this.filmStripVisible = on;
        this.updateFilmStrip();
    }

    toggleFullscreen() { return this._toggleFullscreen(); }

    downloadOriginal() {
        const a = document.createElement('a');
        a.href = this._downloadURL();
        a.download = '';
        document.body.appendChild(a);
        a.click();
        a.remove();
    }

    _downloadURL() {
        const url = this._imageURLFn(this.currentPath);
        return url + (url.includes('?') ? '&' : '?') + 'download=1';
    }

    _updateFullscreenButton() {
        const btn = this.container.querySelector('.viewer-fullscreen-btn');
        if (!btn) return;
        const on = Fullscreen.active();
        const label = on ? t('Leave full screen') : t('Full screen');
        btn.setAttribute('aria-pressed', String(on));
        btn.setAttribute('aria-label', label);
        btn.title = label;
        btn.innerHTML = on ? Viewer.FULLSCREEN_OFF_ICON : Viewer.FULLSCREEN_ON_ICON;
    }

    _enterCropMode() {
        const toolbar = this.container.querySelector('.viewer-toolbar');
        const filename = this.currentPath.split('/').pop();

        toolbar.innerHTML = `
            <button class="btn viewer-crop-cancel" title="${t('Cancel (Esc)')}">${t('Cancel')}</button>
            <span class="viewer-filename">${escapeHtml(filename)}</span>
            <select class="viewer-crop-ratio" title="${t('Aspect ratio')}">
                <option value="">${t('Free')}</option>
                <option disabled>──────────</option>
                <option value="1">1:1</option>
                <option value="1.3333">4:3</option>
                <option value="0.75">3:4</option>
                <option value="1.5">3:2</option>
                <option value="0.6667">2:3</option>
                <option value="1.7778">16:9</option>
                <option value="0.5625">9:16</option>
                <option disabled>──────────</option>
                <option value="1.85">1.85:1 Flat</option>
                <option value="2.35">2.35:1 Anamorphic</option>
                <option value="2.39">2.39:1 DCI Scope</option>
            </select>
            <button class="btn viewer-crop-apply active" title="${t('Apply crop (Enter)')}">${t('Apply Crop')}</button>
        `;

        toolbar.querySelector('.viewer-crop-cancel').addEventListener('click', () => this._exitCropMode());
        toolbar.querySelector('.viewer-crop-apply').addEventListener('click', () => this._applyCrop());
        toolbar.querySelector('.viewer-crop-ratio').addEventListener('change', (e) => {
            const val = e.target.value;
            if (this._cropTool) this._cropTool.setAspectRatio(val ? parseFloat(val) : null);
        });

        // Hide nav and delete buttons — they remain in the DOM but are not usable during crop
        const prevBtn = this.container.querySelector('.viewer-prev');
        const nextBtn = this.container.querySelector('.viewer-next');
        if (prevBtn) prevBtn.style.visibility = 'hidden';
        if (nextBtn) nextBtn.style.visibility = 'hidden';

        // Reset zoom to fit so the overlay covers the full visible image.
        if (this._zoomTool) this._zoomTool.reset();

        const img = this.container.querySelector('.viewer-image-container img');
        this._cropTool = new CropTool(img);

        // Crop draws on the photo and owns the keyboard while it does; the
        // class tells the global shortcuts to stand back (app-keyboard.js).
        this._cropTool._overlay.classList.add('keyboard-owner');

        this._cropKeyHandler = (e) => {
            if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this._exitCropMode(); }
            if (e.key === 'Enter')  { e.preventDefault(); e.stopImmediatePropagation(); this._applyCrop(); }
        };
        document.addEventListener('keydown', this._cropKeyHandler);
    }

    _exitCropMode() {
        if (this._cropKeyHandler) {
            document.removeEventListener('keydown', this._cropKeyHandler);
            this._cropKeyHandler = null;
        }
        if (this._cropTool) {
            this._cropTool.destroy();
            this._cropTool = null;
        }
        this.render();
    }

    async _applyCrop() {
        if (!this._cropTool) return;
        const rect = this._cropTool.getRect();
        if (!rect) return;

        const applyBtn = this.container.querySelector('.viewer-crop-apply');
        if (applyBtn) {
            applyBtn.disabled = true;
            applyBtn.textContent = t('Saving…');
        }

        try {
            const file = await this._currentFilePath();
            if (!file) throw new Error(t('This photo could not be found on disk.'));
            await API.crop(file, rect.x, rect.y, rect.width, rect.height);
            this._showChangedFile();
            this._exitCropMode();
        } catch (err) {
            if (applyBtn) {
                applyBtn.disabled = false;
                applyBtn.textContent = t('Apply Crop');
            }
            const toolbar = this.container.querySelector('.viewer-toolbar');
            if (toolbar) {
                let errEl = toolbar.querySelector('.viewer-crop-error');
                if (!errEl) {
                    errEl = document.createElement('span');
                    errEl.className = 'viewer-crop-error';
                    toolbar.appendChild(errEl);
                }
                errEl.textContent = err.message || t('Crop failed');
            }
        }
    }

    // When the file of the photo on screen was changed here, or null.
    _changedAt() {
        return Viewer.changedAt.get(this.currentPath) ?? null;
    }

    // _showChangedFile shows the photo on screen anew after its file
    // changed: the full-size photo, bypassing the stored preview, and every
    // thumbnail of it in the page — the film strip's, and the tiles of the
    // place below, which a browser would otherwise take from its memory for
    // as long as the page is open, however the server answers.
    _showChangedFile() {
        const at = Date.now();
        Viewer.changedAt.set(this.currentPath, at);
        const ref = this._menu._libraryRef(this.currentPath);
        const marks = ref
            ? [`/api/library/${ref.lib}/thumb/${ref.id}`]
            : [new URLSearchParams({ path: this.currentPath }).toString()];
        for (const img of document.querySelectorAll('img')) {
            const src = img.getAttribute('src') || '';
            if (marks.some(m => `${src}&`.includes(`${m}&`) || `${src}?`.includes(`${m}?`))) {
                img.src = withChangeMark(src.replace(/[?&]t=\d+$/, ''), at);
            }
        }
        const strip = this.filmStripEl?.children[this.currentIndex]?.querySelector('img');
        if (strip) strip.src = withChangeMark(this._thumbURLFn(this.currentPath), at);
    }

    // The photo on screen as a path under the browse boundary, which the
    // APIs that change a file take. A library photo's key is not one: its
    // file is looked up. null, said in a toast, when there is none.
    async _currentFilePath() {
        const ref = this._menu._libraryRef(this.currentPath);
        if (!ref) return this.currentPath;
        const photo = await readLibraryPhoto(ref);
        if (!photo) return null;
        const rel = App._boundaryPaths([photo.path], null);
        if (!rel) { App._outsideBoundary(); return null; }
        return rel[0];
    }

    // --- Turning (ADR-0065) ---

    canRotate() {
        return !this._readOnly && !isVideoName(this.currentPath);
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
            const file = await this._currentFilePath();
            if (!file) return;
            await App.whileSlow(t('Turning the photo…'), () => API.rotate(file, quarters));
            this._showChangedFile();
            this.render();
        } catch (err) {
            App.showToast(t('The photo could not be turned: {err}', { err: err.message }));
        } finally {
            this._rotating = false;
        }
    }

    // Why the photo on screen cannot be turned here, or null.
    rotateUnavailable() {
        if (/\.(heic|heif|hif)$/i.test(this.currentPath) && !App.toolsStatus?.sips?.available) {
            return t('A HEIF photo can only be turned on a Mac: writing HEIF takes macOS\'s sips.');
        }
        return null;
    }

    // --- Marking a face ---

    _enterFaceMode(ref, faces, names) {
        if (this._faceTool || this._cropTool) return;
        const toolbar = this.container.querySelector('.viewer-toolbar');
        const filename = this.currentPath.split('/').pop();
        toolbar.innerHTML = `
            <div class="viewer-group viewer-group-start">
                <button class="btn viewer-face-cancel" title="${t('Cancel (Esc)')}">${t('Cancel')}</button>
                <span class="viewer-filename">${escapeHtml(filename)}</span>
            </div>
            <span class="viewer-face-hint">${t('Drag a frame around the face, then type who it is.')}</span>
            <div class="viewer-group viewer-group-end">
                <button class="btn active viewer-face-save" title="${t('Save (Return)')}">${t('Save')}</button>
            </div>`;
        toolbar.querySelector('.viewer-face-cancel').addEventListener('click', () => this._exitFaceMode());
        toolbar.querySelector('.viewer-face-save').addEventListener('click', () => this._saveFace());
        this.container.querySelectorAll('.viewer-prev, .viewer-next').forEach(b => { b.style.visibility = 'hidden'; });
        if (this._zoomTool) this._zoomTool.reset();

        const img = this.container.querySelector('.viewer-image-container img');
        this._faceTool = new FaceMarkTool(img, {
            faces, names,
            onSave: async (box) => reportSkipped(await PeopleAPI.markFace(ref.lib, ref.photo, box)),
        });
        // Capturing: Return and Escape belong to the marking, the name field
        // included, before the shortcuts of the place see them.
        this._faceKeyHandler = (e) => {
            if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this._exitFaceMode(); }
            if (e.key === 'Enter' && this._faceTool?.hasFrame()) { e.preventDefault(); e.stopImmediatePropagation(); this._saveFace(); }
        };
        window.addEventListener('keydown', this._faceKeyHandler, true);
    }

    async _saveFace() {
        if (!this._faceTool || !(await this._faceTool.save())) return;
        this._exitFaceMode();
        this.reloadInfo();
    }

    _exitFaceMode() {
        this._leaveFaceTool();
        this.render();
    }

    _leaveFaceTool() {
        if (this._faceKeyHandler) window.removeEventListener('keydown', this._faceKeyHandler, true);
        this._faceKeyHandler = null;
        this._faceTool?.destroy();
        this._faceTool = null;
    }
}

Viewer.FULLSCREEN_ON_ICON = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1.5 5 1.5 1.5 5 1.5"/><polyline points="9 1.5 12.5 1.5 12.5 5"/><polyline points="12.5 9 12.5 12.5 9 12.5"/><polyline points="5 12.5 1.5 12.5 1.5 9"/></svg>';
Viewer.FULLSCREEN_OFF_ICON = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="5 1.5 5 5 1.5 5"/><polyline points="12.5 5 9 5 9 1.5"/><polyline points="9 12.5 9 9 12.5 9"/><polyline points="1.5 9 5 9 5 12.5"/></svg>';

// Viewer.changedAt: the photos whose files were changed in this page — a
// crop, a turn — by viewer key, with when. Kept across viewers, since the
// browser keeps the pictures it showed for as long as the page is open.
Viewer.changedAt = new Map();

// withChangeMark makes url a new address for the picture as it is after a
// change at time at; null leaves it as it is.
function withChangeMark(url, at) {
    if (!at) return url;
    return `${url}${url.includes('?') ? '&' : '?'}t=${at}`;
}
