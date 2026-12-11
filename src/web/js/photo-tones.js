// photo-tones.js — what a photo's pixels say about its tones and colours:
// the histograms of brightness and of red, green and blue, and the few
// readings a photographer looks for in them. Pure: pixels in (RGBA bytes,
// as a canvas gives them), numbers and words out; the info panel shows them
// (info-histogram.js).

// sRGB byte → linear light, once.
const SRGB_TO_LINEAR = Array.from({ length: 256 }, (_, i) => {
    const v = i / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});

// OKLab of a linear RGB colour (Björn Ottosson, 2020).
function oklab(r, g, b) {
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
        0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
    ];
}

const GREY_CHROMA = 0.03;      // below it a pixel has no hue (as hueNameOf)
const MAIN_COLOUR_SHARE = 0.05; // a colour shown has at least this share
const MAIN_COLOURS = 4;

function analysePixels(data) {
    const t = tally(data);
    const n = t.count || 1;
    const mean = t.sumY / n / 255;
    const sd = Math.sqrt(Math.max(0, t.sumY2 / n - (t.sumY / n) ** 2)) / 255;
    return {
        hist: t.hist,
        mean,
        key: mean < 0.3 ? 'Dark (low key)' : mean > 0.65 ? 'Bright (high key)' : 'Balanced',
        contrastWord: sd < 0.15 ? 'Low' : sd > 0.28 ? 'High' : 'Medium',
        low: percentile(t.hist.y, n, 0.01),
        high: percentile(t.hist.y, n, 0.99),
        clippedShadows: t.shadows / n,
        clippedHighlights: t.highlights / n,
        colourfulWord: colourfulness(t, n),
        cast: colourCast(t.sumA / n, t.sumB / n),
        colours: mainColours(t.sectors, n),
    };
}

// One pass over the pixels; a transparent pixel is not part of the photo.
function tally(data) {
    const hist = { y: new Uint32Array(256), r: new Uint32Array(256), g: new Uint32Array(256), b: new Uint32Array(256) };
    // 12 hue sectors of 30° and a 13th for grey: count and OKLab sums.
    const sectors = Array.from({ length: 13 }, () => ({ n: 0, l: 0, a: 0, b: 0 }));
    const t = { hist, sectors, count: 0, sumY: 0, sumY2: 0, shadows: 0, highlights: 0,
        sumA: 0, sumB: 0, rg: [0, 0], yb: [0, 0] };
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const y = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
        hist.y[y]++; hist.r[r]++; hist.g[g]++; hist.b[b]++;
        t.count++;
        t.sumY += y;
        t.sumY2 += y * y;
        if (Math.max(r, g, b) <= 2) t.shadows++;
        if (Math.max(r, g, b) >= 253) t.highlights++;
        // Hasler and Süsstrunk's opponent axes, for colourfulness.
        const rg = r - g, yb = 0.5 * (r + g) - b;
        t.rg[0] += rg; t.rg[1] += rg * rg;
        t.yb[0] += yb; t.yb[1] += yb * yb;
        const [L, A, B] = oklab(SRGB_TO_LINEAR[r], SRGB_TO_LINEAR[g], SRGB_TO_LINEAR[b]);
        t.sumA += A; t.sumB += B;
        const chroma = Math.hypot(A, B);
        const hue = (Math.atan2(B, A) * 180 / Math.PI + 360) % 360;
        const s = sectors[chroma < GREY_CHROMA ? 12 : Math.floor(hue / 30) % 12];
        s.n++; s.l += L; s.a += A; s.b += B;
    }
    return t;
}

// The highest bin but the two ends, to scale a histogram by: a clipped
// black or white would flatten the rest of the curve.
function innerPeak(bins) {
    let peak = 1;
    for (let i = 1; i < 255; i++) if (bins[i] > peak) peak = bins[i];
    return peak;
}

function percentile(bins, n, q) {
    let seen = 0;
    for (let i = 0; i < 256; i++) {
        seen += bins[i];
        if (seen >= q * n) return i;
    }
    return 255;
}

// Hasler and Süsstrunk (2003), with their words for the steps.
function colourfulness(t, n) {
    const mRg = t.rg[0] / n, mYb = t.yb[0] / n;
    const sRg = Math.sqrt(Math.max(0, t.rg[1] / n - mRg * mRg));
    const sYb = Math.sqrt(Math.max(0, t.yb[1] / n - mYb * mYb));
    const m = Math.hypot(sRg, sYb) + 0.3 * Math.hypot(mRg, mYb);
    if (m < 3) return 'None (black and white)';
    if (m < 15) return 'Slight';
    if (m < 33) return 'Moderate';
    if (m < 59) return 'Strong';
    return 'Very strong';
}

// The whole photo's average leaning, by the hue it leans to: red to yellow
// is warm, cyan to blue cool, green and magenta a tint.
function colourCast(a, b) {
    if (Math.hypot(a, b) < 0.008) return 'Neutral';
    const hue = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360;
    if (hue >= 20 && hue < 115) return 'Warm';
    if (hue >= 115 && hue < 180) return 'Green tint';
    if (hue >= 180 && hue < 300) return 'Cool';
    return 'Magenta tint';
}

// The colours that take a visible share, as the average of their pixels.
function mainColours(sectors, n) {
    return sectors
        .map(s => ({ s, share: s.n / n }))
        .filter(({ share }) => share >= MAIN_COLOUR_SHARE)
        .sort((x, y) => y.share - x.share)
        .slice(0, MAIN_COLOURS)
        .map(({ s, share }) => {
            const a = s.a / s.n, b = s.b / s.n;
            return { l: s.l / s.n, c: Math.hypot(a, b), h: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360, share };
        });
}
