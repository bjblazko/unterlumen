// info-histogram.js — the photo's tones and colours, at the top of the info
// panel: a histogram of its brightness or of its red, green and blue, and
// what can be read from it (how bright, how much contrast, what is clipped,
// how colourful, warm or cool, its main colours).
//
// Everything is measured in the browser from the photo's thumbnail, so it
// works for any photo, in a library or not, and sends nothing anywhere. A
// thumbnail is enough for a histogram's shape and the shares below it; it
// is not a measurement of single pixels.

const HISTOGRAM_MODE_KEY = 'info-histogram-mode';
const HISTOGRAM_SIDE = 320;   // the longest side measured, in pixels
const HISTOGRAM_CACHE = 60;   // photos remembered

class InfoHistogram {
    constructor(panel) {
        this._panel = panel;
        this._mode = localStorage.getItem(HISTOGRAM_MODE_KEY) === 'rgb' ? 'rgb' : 'luma';
        this._results = new Map();   // key → analysis, or null when it failed
        this._pending = new Set();
    }

    // The section for the photo the panel shows; while it is measured, the
    // section stands without its chart, so the panel does not jump.
    render(d, panelKey) {
        if (!d || isVideoName(d.name || d.path || '')) return '';
        const key = this._key(d, panelKey);
        if (!this._results.has(key)) {
            this._measure(key, this._imageURL(d, panelKey), panelKey);
            return this._panel.section('Histogram', ['<div class="info-histogram-wait"></div>']);
        }
        const a = this._results.get(key);
        if (!a) return '';
        return this._panel.section('Histogram', [
            this._modeSwitch(),
            this._chart(a),
            ...this._rows(a),
        ]);
    }

    attachEvents(container) {
        container.querySelectorAll('.info-histogram-mode button[data-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.dataset.mode === this._mode) return;
                this._mode = btn.dataset.mode;
                localStorage.setItem(HISTOGRAM_MODE_KEY, this._mode);
                this._panel.render();
            });
        });
    }

    _key(d, panelKey) {
        return `${panelKey}|${d.modified ?? ''}|${d.size ?? ''}`;
    }

    _imageURL(d, panelKey) {
        const [kind, lib, photo] = String(panelKey).split(':');
        if (kind === 'lib' && lib && photo) return LibraryAPI.thumbURL(lib, photo);
        // Decoded from the photo and cached, never the camera's embedded
        // preview: that one is often 160 pixels wide and toned differently.
        return `/api/thumbnail?${new URLSearchParams({ path: panelKey, quality: 'high', size: HISTOGRAM_SIDE })}`;
    }

    async _measure(key, url, panelKey) {
        if (this._pending.has(key)) return;
        this._pending.add(key);
        let result = null;
        try {
            result = analysePixels(await thumbnailPixels(url));
        } catch {
            result = null;   // no thumbnail: no section, as for a video
        }
        this._pending.delete(key);
        this._results.set(key, result);
        if (this._results.size > HISTOGRAM_CACHE) this._results.delete(this._results.keys().next().value);
        if (this._panel.currentPath === panelKey && this._panel.expanded) this._panel.render();
    }

    _modeSwitch() {
        const btn = (mode, label) =>
            `<button type="button" data-mode="${mode}" aria-pressed="${this._mode === mode}">${escapeHtml(t(label))}</button>`;
        return `<div class="seg info-histogram-mode" role="group" aria-label="${escapeHtml(t('Histogram'))}">` +
            btn('luma', 'Brightness') + btn('rgb', 'RGB') + '</div>';
    }

    _chart(a) {
        const label = this._mode === 'rgb'
            ? t('Histogram of red, green and blue')
            : t('Histogram of brightness');
        const channels = this._mode === 'rgb' ? ['r', 'g', 'b'] : ['y'];
        const curves = channels.map(c => smoothBins(a.hist[c]));
        const peak = Math.max(...curves.map(innerPeak));
        const paths = curves.map((bins, i) =>
            `<path class="hist-${channels[i] === 'y' ? 'luma' : channels[i]}" d="${histogramPath(bins, peak)}"/>`).join('');
        return `<svg class="info-histogram" viewBox="0 0 256 64" preserveAspectRatio="none" role="img" aria-label="${escapeHtml(label)}">${paths}</svg>` +
            `<div class="info-histogram-axis" aria-hidden="true"><span>${escapeHtml(t('Shadows'))}</span><span>${escapeHtml(t('Highlights'))}</span></div>`;
    }

    _rows(a) {
        const p = this._panel;
        return [
            p.row('Brightness', `${formatPercent(a.mean)} · ${t(a.key)}`),
            p.row('Contrast', t(a.contrastWord)),
            p.row('Tonal range', `${a.low} – ${a.high}`),
            p.row('Clipped', t('{shadows} shadows · {highlights} highlights', {
                shadows: formatPercent(a.clippedShadows, true), highlights: formatPercent(a.clippedHighlights, true),
            })),
            p.row('Colourfulness', t(a.colourfulWord)),
            p.row('Colour cast', t(a.cast)),
            this._colourRow(a.colours),
        ];
    }

    // The photo's own colours as marks: each with its name and share
    // (ADR-0030, "A photo's own colour as a mark").
    _colourRow(colours) {
        if (!colours.length) return '';
        const items = colours.map(c =>
            `<span class="info-colour"><span class="info-colour-swatch" style="background:${photoColour(c)}"></span>` +
            `${escapeHtml(c.c < 0.03 ? t('grey') : hueNameOf(c))} ${escapeHtml(formatPercent(c.share))}</span>`).join('');
        return '<div class="info-row info-colours-row">' +
            `<span class="info-label">${escapeHtml(t('Main colours'))}</span>` +
            `<span class="info-value info-colours">${items}</span></div>`;
    }
}

function formatPercent(share, fine = false) {
    const pct = share * 100;
    if (fine && pct > 0 && pct < 1) return '<1 %';
    return `${Math.round(pct)} %`;
}

// The thumbnail's pixels, at most HISTOGRAM_SIDE on its longest side.
function thumbnailPixels(url) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
            const scale = Math.min(1, HISTOGRAM_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
            const w = Math.max(1, Math.round(img.naturalWidth * scale));
            const h = Math.max(1, Math.round(img.naturalHeight * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(img, 0, 0, w, h);
            resolve(ctx.getImageData(0, 0, w, h).data);
        };
        img.onerror = () => reject(new Error('no thumbnail'));
        img.src = url;
    });
}

// A filled curve over 256 bins, scaled to peak.
function histogramPath(bins, peak) {
    let d = 'M0 64';
    for (let i = 0; i < 256; i++) {
        const h = Math.min(64, 64 * bins[i] / peak);
        d += `L${i + 0.5} ${(64 - h).toFixed(1)}`;
    }
    return d + 'L256 64Z';
}

// A small thumbnail and JPEG's rounding leave every other bin empty: the
// comb that makes says nothing about the photo, so neighbours are averaged.
function smoothBins(bins) {
    const weights = [1, 2, 3, 2, 1];
    return Array.from({ length: 256 }, (_, i) => {
        let sum = 0, w = 0;
        weights.forEach((k, j) => {
            const at = i + j - 2;
            if (at >= 0 && at < 256) { sum += k * bins[at]; w += k; }
        });
        return sum / w;
    });
}
