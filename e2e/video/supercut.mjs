// A silent supercut of Unterlumen for social media: `npm run supercut` in e2e/.
//
// Runs on the same throwaway stage as the README pictures (stage.mjs), drives
// the app scene by scene and records what Chrome paints (the DevTools
// screencast, with timestamps), only while a scene moves: its preparation is
// not in the film. ffmpeg then lays the frames out at 30 fps into a square
// H.264 MP4 without sound. Captions are drawn into the page in the app's own
// type. Needs ffmpeg and Chrome (the 3D view uses WebGPU).
//
// The binary must be built first: cd src && go build -o ../unterlumen .

import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
import os, { tmpdir } from 'node:os';
import path from 'node:path';
import { REPO, BASE, preparePhotos, startServer, seed, showHomePath } from '../screenshots/stage.mjs';
import { ready, settle, openFolder, openLibrary, thingsSettled, memoriesDay, search } from '../screenshots/shots.mjs';

const OUT = path.join(REPO, 'e2e/video/out');
// Each film is made anew per format, never cropped: 16:9 for most places,
// 9:16 for Instagram. css is the page's size, out the film's.
const FORMATS = {
    landscape: { css: [1280, 720], out: [1920, 1080] },
    portrait: { css: [810, 1440], out: [1080, 1920] },
    square: { css: [900, 900], out: [1080, 1080] },
};
const FPS = 30;
// Every cut falls on a bar of 4/4 at BPM, so music of that tempo laid on from
// 0 s cuts with it. A scene lasts one bar unless it says more.
const BPM = 120;
const BAR = 4 * 60 / BPM;   // seconds

// SUPERCUT_LANG=de films the German interface with German captions.
// SUPERCUT_FORMATS and SUPERCUT_LANGS list what to film, all on one stage.
const FORMAT_LIST = (process.env.SUPERCUT_FORMATS || 'landscape,portrait').split(',');
const LANG_LIST = (process.env.SUPERCUT_LANGS || 'en,de').split(',');
let LANG = 'en';
let VIEW = { width: 1280, height: 720 }; // the page of the film being made
let FORMAT = 'landscape';
const DE_WORDS = (() => {
    const ctx = { globalThis: {} };
    vm.runInNewContext(readFileSync(path.join(REPO, 'src/web/i18n/de.js'), 'utf8'), ctx);
    return ctx.globalThis.I18N_WORDS.de;
})();
// The interface's own words (chart titles) in the film's language.
const ui = s => (LANG === 'de' ? DE_WORDS[s] ?? s : s);
const CAPTIONS_DE = {
    'Every photo’s tones at a glance': 'Die Tonwerte jedes Fotos auf einen Blick',
    '…and in red, green and blue': '…und in Rot, Grün und Blau',
    'Turn a photo, without loss': 'Fotos drehen, ohne Verlust',
    'Mark wrongly recognised objects…': 'Falsch erkannte Objekte markieren…',
    '…and the library learns from it': '…und die Bibliothek lernt daraus',
    'Take photos out of a published gallery': 'Fotos aus einer veröffentlichten Galerie nehmen',
    'Move a gallery; its link stays': 'Galerie verschieben, der Link bleibt',
    'This day in earlier years': 'Dieser Tag in früheren Jahren',
    'One sheet, laid out by chance': 'Ein Blatt, vom Zufall gelegt',
    'Cull your photos where they are': 'Fotos sichten, wo sie liegen',
    'Name someone once…': 'Einmal benennen…',
    '…and find them in every photo': '…und in jedem Foto finden',
    'Rate with the keys 1 to 5': 'Bewerten mit den Tasten 1 bis 5',
    'Every copy of a photo, found': 'Jede Kopie eines Fotos, gefunden',
    'Catalog any folder as a library': 'Jeder Ordner wird zur Bibliothek',
    'People, recognised on your computer': 'Personen, erkannt auf deinem Rechner',
    'Find the things in your photos': 'Finde die Dinge in deinen Fotos',
    'Every photo on one map, in 3D too': 'Alle Fotos auf einer Karte, auch in 3D',
    '…and on one timeline': '…und auf einer Zeitleiste',
    'Statistics in nine topics': 'Statistik in neun Themen',
    'Colours and their combinations': 'Farben und ihre Kombinationen',
    'Your library as a cloud of light': 'Deine Bibliothek als Wolke aus Licht',
    'Home and journeys over the years': 'Zuhause und Reisen über die Jahre',
    'On your phone, too': 'Auch auf dem Handy',
};
const captionText = c => (LANG === 'de' ? CAPTIONS_DE[c] ?? c : c);

const wait = ms => new Promise(r => setTimeout(r, ms));

// A caption at the foot of the frame, in the app's own type and colours.
async function caption(page, text) {
    await page.evaluate((t) => {
        document.getElementById('supercut-caption')?.remove();
        const el = document.createElement('div');
        el.id = 'supercut-caption';
        el.textContent = t;
        Object.assign(el.style, {
            position: 'fixed', left: '50%', bottom: '28px', transform: 'translateX(-50%)', zIndex: 9999,
            background: 'var(--fg)', color: 'var(--bg)', font: '600 24px/1.25 var(--font-sans)',
            padding: '12px 20px', borderRadius: '4px', whiteSpace: 'nowrap',
        });
        document.body.appendChild(el);
        // Never over a map's attribution (OpenStreetMap's licence asks for
        // it to be seen): above it instead.
        const box = el.getBoundingClientRect();
        for (const a of document.querySelectorAll('.maplibregl-ctrl-attrib')) {
            const r = a.getBoundingClientRect();
            if (r.width && r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top) {
                el.style.bottom = `${innerHeight - r.top + 12}px`;
            }
        }
    }, text);
}

// Moves the pointer from a to b in steps over ms.
async function glide(page, [x0, y0], [x1, y1], ms, { down = false } = {}) {
    const steps = Math.max(2, Math.round(ms / 33));
    await page.mouse.move(x0, y0);
    if (down) await page.mouse.down();
    for (let i = 1; i <= steps; i++) {
        await page.mouse.move(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps);
        await wait(ms / steps);
    }
    if (down) await page.mouse.up();
}

// Scrolls the scrolling area under (x, y) by dy pixels over ms, a little
// every frame and eased at both ends: the wheel's steps jumped visibly in
// the film. Reaches into a same-origin frame (the phones) under the point.
async function smoothScroll(page, [x, y], dy, ms) {
    await page.evaluate(({ x, y, dy, ms }) => new Promise((done) => {
        let doc = document, px = x, py = y, el = doc.elementFromPoint(px, py);
        while (el && el.tagName === 'IFRAME') {
            const r = el.getBoundingClientRect(), f = r.width / el.offsetWidth; // a scaled frame
            doc = el.contentDocument; px = (px - r.left) / f - el.clientLeft; py = (py - r.top) / f - el.clientTop;
            el = doc.elementFromPoint(px, py);
        }
        // The nearest area that scrolls down, or else sideways (the
        // Timeline's band, which turns the wheel into scrollLeft).
        const scrolls = (e, axis) => e.style && (axis === 'y'
            ? e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)
            : e.scrollWidth > e.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowX));
        let box = null, prop = 'scrollTop';
        for (const [axis, p] of [['y', 'scrollTop'], ['x', 'scrollLeft']]) {
            for (let e = el; e && !box; e = e.parentElement) if (scrolls(e, axis)) { box = e; prop = p; }
            if (box) break;
        }
        box ||= doc.scrollingElement;
        const from = box[prop], t0 = performance.now();
        const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
        const step = (now) => {
            const t = Math.min(1, (now - t0) / ms);
            box[prop] = from + dy * ease(t);
            if (t < 1) requestAnimationFrame(step); else done();
        };
        requestAnimationFrame(step);
    }), { x, y, dy, ms });
}

const chart = (page, title) => page.locator('.stats-chart')
    .filter({ has: page.locator('.stats-chart-title', { hasText: new RegExp(`^${ui(title)}$`) }) });

// A 3D view of a statistics topic in its Full view, turned by a drag.
function stage3D(topic, title, text) {
    return {
        caption: text,
        bars: 1,
        prepare: async (page) => {
            await ready(page, BASE, `statistics/${topic}`);
            const stage = chart(page, title);
            await stage.locator('.point-stage-canvas').waitFor();
            await stage.locator('.stats-stage-btn').click();
            await settle(page, 2000);
        },
        act: async (page) => {
            const box = await page.locator('.point-stage-canvas:visible').first().boundingBox();
            const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
            await glide(page, [cx - 180, cy], [cx + 220, cy - 30], BAR * 1000 - 100, { down: true });
        },
    };
}

// The colourful run the histogram steps through: the owner's tulips when
// their photos are on the stage (1600 px, shown at once), else the
// examples' fruit and flowers (26 MP, a moment black while decoded).
const OWN_TULIPS = path.join(os.homedir(), 'Pictures/Unterlumen-Film/Natur und Blumen/_DSF1536.jpg');
const [COLOURFUL, FIRST_COLOURFUL] = !process.env.STAGE_PHOTOS && existsSync(OWN_TULIPS)
    ? ['Natur und Blumen', '_DSF1536.jpg']
    : ['2025', '_DSF1321.jpg'];

// For the upright film, upright photos: the owner's most colourful, moved
// (never copied: Duplicates would find them) into a folder of their own on
// the stage, so the viewer steps from one to the next.
const UPRIGHT = 'Favourites';
const UPRIGHT_PHOTOS = ['IMG_3621', 'IMG_5413', '_DSF6930', 'DSCF2674', '2025-05-31_14-30-09_X-T50_DSF8999',
    '2026-05-23_X-T50_XF23mmF2-R-WR_DSCF8169', '2026-05-23_X-T50_XF23mmF2-R-WR_DSCF8182', '2026-10-06_DSCF2491']
    .map(n => `${n}.jpg`);

function gatherUpright(root) {
    const from = path.join(root, 'Natur und Blumen');
    if (!UPRIGHT_PHOTOS.every(n => existsSync(path.join(from, n)))) return false;
    mkdirSync(path.join(from, UPRIGHT));
    for (const n of UPRIGHT_PHOTOS) renameSync(path.join(from, n), path.join(from, UPRIGHT, n));
    return true;
}
let uprightRun = false;

// A thing the library learns from: taken away (through the API) from three
// photos of one that SigLIP found — a detector's find is not learned from
// (ADR-0066). The most frequent first; the scene then takes it from a fourth.
async function learnableThing() {
    await thingsSettled(BASE);
    const lib = (await (await fetch(`${BASE}/api/library/`)).json())[0].id;
    const learned = async () => (await (await fetch(`${BASE}/api/library/things/learned`)).json()).map(x => x.thing);
    const already = await learned();
    const top = await (await fetch(`${BASE}/api/library/things`)).json();
    for (const { thing } of top.slice(0, 12)) {
        const found = await (await fetch(`${BASE}/api/library/search?ids=${lib}&thing=${encodeURIComponent(thing)}&limit=6`)).json();
        if (found.results.length < 5) continue;
        if (!already.includes(thing)) {
            for (const p of found.results.slice(1, 4)) {
                await fetch(`${BASE}/api/library/${lib}/photo/${p.id}/things/${encodeURIComponent(thing)}`, { method: 'DELETE' });
            }
            if (!(await learned()).includes(thing)) continue;
        }
        return thing;
    }
    throw new Error('No thing the library could learn from.');
}

// Each scene: its caption, a preparation that is not filmed, and a motion
// that is, for `bars` bars of music. No two neighbours move alike.
const scenes = [
    {
        caption: 'Cull your photos where they are',
        bars: 1,
        prepare: async (page) => {
            await ready(page, BASE, 'folders');
            await openFolder(page, 'Travel');
            await page.locator('[data-type="image"]').nth(4).click();
            if (!await page.locator('.info-panel.expanded').count()) await page.keyboard.press('i');
            await page.waitForSelector('.info-panel.expanded .maplibregl-canvas');
            await settle(page, 1500);
        },
        act: async (page) => {
            await smoothScroll(page, [300, 500], 350, BAR * 1000 - 200);
        },
    },
    {
        // The photo selected in the scene before: stars from the number keys,
        // written to its sidecar, shown in the info panel.
        caption: 'Rate with the keys 1 to 5',
        bars: 1,
        prepare: async (page) => {
            await page.locator('[data-type="image"]').nth(4).click();
            await settle(page, 400);
        },
        act: async (page) => {
            for (const key of ['2', '3', '4', '5']) { await page.keyboard.press(key); await wait(420); }
        },
    },
    {
        // The newest first: the histogram, stepping through bright photos.
        caption: 'Every photo’s tones at a glance',
        prepare: async (page) => {
            await ready(page, BASE, 'folders');
            await page.evaluate(() => localStorage.setItem('info-histogram-mode', 'luma'));
            // Folders reopens the folder last open (Travel, from the scenes
            // before): back to the top first.
            const top = page.locator('.crumb[data-path=""]').first();
            if (await top.count() && !(await top.getAttribute('class')).includes('crumb-current')) {
                await top.click();
                await page.locator('.crumb-current[data-path=""]').first().waitFor({ state: 'attached' });
            }
            const upright = FORMAT === 'portrait' && uprightRun;
            const folder = upright ? `Natur und Blumen/${UPRIGHT}` : COLOURFUL;
            let first = FIRST_COLOURFUL;
            if (upright) {
                await openFolder(page, 'Natur und Blumen');
                await page.locator(`.dir-item[data-name="${UPRIGHT}"]`).first().click();
                await page.keyboard.press('Enter');
                await page.locator(`[data-type="image"][data-name="${UPRIGHT_PHOTOS[0]}"]`).or(page.locator(`[data-type="image"][data-name="${UPRIGHT_PHOTOS[1]}"]`)).first().waitFor();
                first = await page.locator('[data-type="image"]').first().getAttribute('data-name'); // the grid's own order
            } else {
                await openFolder(page, COLOURFUL);
            }
            // A long folder draws only the tiles in view: scroll until it is there.
            const tile = page.locator(`[data-type="image"][data-name="${first}"]`);
            for (let i = 0; i < 80 && !await tile.count(); i++) {
                await page.evaluate(() => {
                    const img = document.querySelector('[data-type="image"]');
                    let box = img?.parentElement;
                    while (box && !(box.scrollHeight > box.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
                    (box || document.scrollingElement).scrollTop += 600;
                });
                await wait(150);
            }
            // The histogram reads a 320 px thumbnail; made beforehand, each
            // photo's curve is there the moment it is shown.
            await page.evaluate(async ({ folder, first }) => {
                const all = [...document.querySelectorAll('[data-type="image"]')].map(el => el.dataset.name);
                const names = all.slice(Math.max(0, all.indexOf(first)), all.indexOf(first) + 9);
                await Promise.all(names.map(n => fetch(`/api/thumbnail?path=${encodeURIComponent(folder + '/' + n)}&quality=high&size=320`)));
                // and the photos themselves, decoded, so the viewer never shows black
                await Promise.all(names.map(n => new Promise((ok) => {
                    const img = new Image();
                    img.onload = img.onerror = () => (img.decode ? img.decode().catch(() => {}).then(ok) : ok());
                    img.src = API.imageURL(folder + '/' + n);
                    (window.supercutKeep ||= []).push(img);
                })));
            }, { folder, first });
            await tile.dblclick();
            await page.waitForFunction(() => [...document.querySelectorAll('.viewer img')].some(i => i.complete && i.naturalWidth > 0));
            if (!await page.locator('.viewer .info-panel.expanded').count()) await page.keyboard.press('i');
            await page.waitForSelector('.viewer .info-histogram path');
            // The photo opened first stays black for a moment; the film
            // starts on the next one, already painted.
            await page.keyboard.press('ArrowRight');
            await settle(page, 1800);
        },
        act: async (page) => {
            for (let i = 0; i < 3; i++) { await wait(450); await page.keyboard.press('ArrowRight'); }
        },
    },
    {
        caption: '…and in red, green and blue',
        prepare: async (page) => { await settle(page, 300); },
        act: async (page) => {
            await wait(250);
            await page.locator('.viewer .info-histogram-mode button').nth(1).click();
            for (let i = 0; i < 2; i++) { await wait(550); await page.keyboard.press('ArrowRight'); }
        },
    },
    {
        caption: 'Turn a photo, without loss',
        prepare: async (page) => {
            await page.keyboard.press('i'); // the photo alone
            await settle(page, 800);
        },
        act: async (page) => {
            await wait(200);
            await page.keyboard.press('r');
            await wait(800);
            await page.keyboard.press('r');
        },
    },
    {
        caption: 'Every copy of a photo, found',
        bars: 1,
        prepare: async (page) => {
            // The viewer of the scenes before stays open over a new place.
            for (let i = 0; i < 5 && await page.locator('.viewer').count(); i++) { await page.keyboard.press('Escape'); await wait(300); }
            await ready(page, BASE, 'duplicates');
            await page.locator('.duplicates-group').first().waitFor({ timeout: 60_000 });
            await settle(page, 1500);
        },
        act: async (page) => {
            const versions = page.locator('.duplicates-version');
            for (let i = 0; i < Math.min(4, await versions.count()); i++) { await versions.nth(i).hover(); await wait(380); }
        },
    },
    {
        caption: 'Catalog any folder as a library',
        bars: 1,
        // The library's folders with the four-photo preview of each — not a
        // photo grid, which the scene before already shows.
        prepare: async (page) => {
            await openLibrary(page, BASE);
            await page.waitForFunction(() => document.querySelectorAll('#lib-pane .folder-tile-mosaic img').length >= 8);
            if (!await page.locator('.info-panel.expanded').count()) await page.keyboard.press('i');
            await page.locator('#lib-pane .folder-tile').first().click();
            await settle(page, 1500);
        },
        act: async (page) => {
            const tiles = page.locator('#lib-pane .folder-tile');
            for (let i = 1; i < Math.min(4, await tiles.count()); i++) { await wait(420); await tiles.nth(i).click(); }
        },
    },
    {
        caption: 'People, recognised on your computer',
        bars: 1,
        prepare: async (page) => {
            await ready(page, BASE, 'people');
            await page.waitForFunction(() => document.querySelectorAll('.people-card img').length >= 4);
            await settle(page, 1500);
        },
        act: async (page) => {
            const cards = page.locator('.people-card');
            for (let i = 0; i < Math.min(5, await cards.count()); i++) { await cards.nth(i).hover(); await wait(360); }
        },
    },
    {
        // A face waiting for a name, with the suggestion the faces already
        // named make: one click names it.
        caption: 'Name someone once…',
        prepare: async (page) => {
            const lib = (await (await fetch(`${BASE}/api/library/`)).json())[0].id;
            await ready(page, BASE, `people/name/${lib}`);
            const suggested = page.locator('.people-group', { has: page.locator('.people-accept') }).first();
            await suggested.waitFor();
            await suggested.evaluate(el => el.scrollIntoView({ block: 'center' }));
            await settle(page, 1200);
        },
        act: async (page) => {
            const accept = page.locator('.people-group .people-accept').first();
            await wait(300);
            await accept.hover(); // not clicked: every film needs the suggestion
        },
    },
    {
        caption: '…and find them in every photo',
        prepare: async (page) => {
            await ready(page, BASE, 'people/person/Mei');
            await page.waitForSelector('.face-tile img');
            await settle(page, 1500);
        },
        act: async (page) => {
            const box = await page.locator('.face-tile').first().boundingBox();
            await smoothScroll(page, [box.x + box.width / 2, box.y + box.height / 2], 300, BAR * 1000 - 200);
        },
    },
    {
        // A word typed into the search bar, the thing it suggests chosen:
        // the photos that show it.
        caption: 'Find the things in your photos',
        bars: 1,
        prepare: async (page) => {
            await thingsSettled(BASE);
            // Libraries opens on the library last open, from the scene before.
            await ready(page, BASE, 'libraries');
            await page.waitForSelector('#lib-pane [data-type="dir"]');
            await settle(page, 1200);
        },
        act: async (page) => {
            await page.locator('#search-bar-input').pressSequentially(LANG === 'de' ? 'Blume' : 'flower', { delay: 70 });
            const option = page.locator('#search-bar-list:not([hidden]) [role="option"]').first();
            await option.waitFor();
            await wait(200);
            await option.click();
            await page.locator('#lib-results-pane [data-type="image"] img').first().waitFor().catch(() => {});
        },
    },
    {
        // Two removals made before; the third, in the panel, teaches it.
        caption: 'Mark wrongly recognised objects…',
        prepare: async (page) => {
            const thing = await learnableThing();
            page.supercutThing = thing;
            await ready(page, BASE, 'libraries');
            await search(page, await page.evaluate(t => ThingWords.name(t), thing));
            await page.locator('#search-bar-list [role="option"]').first().click();
            const results = page.locator('#lib-results-pane [data-type="image"]');
            await results.first().waitFor();
            await results.first().click();
            // The filter of the search may hold the right-hand column: Info
            // from the tool strip, unless it is on already.
            const info = page.locator('.info-head-toggle:visible').first();
            if (await info.count() && (await info.getAttribute('aria-pressed')) !== 'true') await info.click();
            await page.waitForSelector('.info-panel.expanded .info-thing-remove');
            await page.locator('.info-panel.expanded .info-things').evaluate(el => el.scrollIntoView({ block: 'center' }));
            await page.evaluate(() => document.activeElement?.blur());
            await settle(page, 1200);
        },
        act: async (page) => {
            const remove = page.locator(`.info-panel.expanded .info-thing-remove[data-thing="${page.supercutThing}"]`);
            await remove.hover();
            await wait(700);
            await remove.click();
        },
    },
    {
        caption: '…and the library learns from it',
        prepare: async (page) => {
            await ready(page, BASE, 'statistics/things');
            const card = chart(page, 'Learned from your removals');
            await card.locator('.things-learned-row').first().waitFor();
            await card.evaluate(el => el.scrollIntoView({ block: 'center' }));
            await settle(page, 1000);
        },
        act: async (page) => {
            const row = chart(page, 'Learned from your removals').locator('.things-learned-row').first();
            await wait(300);
            await row.locator('.things-learned-review').hover();
            await wait(700);
            await row.locator('.things-learned-undo').hover();
        },
    },
    {
        // Memories follow the browser's date: the clock is set to a day of
        // the stage's photos with the most to show. Only Date stands still;
        // timers keep running for the scenes after.
        caption: 'This day in earlier years',
        bars: 1,
        prepare: async (page) => {
            await page.clock.setFixedTime(new Date(`${await memoriesDay(BASE)}T12:00:00`));
            await ready(page, BASE, 'memories');
            await page.reload();
            await page.waitForSelector('.sheet-tile img');
            await settle(page, 1800);
        },
        act: async (page) => {
            await smoothScroll(page, [VIEW.width / 2, VIEW.height * 0.6], 420, BAR * 1000 - 200);
        },
    },
    {
        caption: 'One sheet, laid out by chance',
        bars: 1,
        prepare: async (page) => {
            await page.locator('.memories-body').evaluate(el => el.scrollTo(0, 0));
            await settle(page, 600);
        },
        act: async (page) => {
            for (let i = 0; i < 3; i++) {
                await page.locator('.memories-shuffle').click();
                await wait(600);
            }
        },
    },
    {
        caption: 'Every photo on one map, in 3D too',
        bars: 1,
        prepare: async (page) => {
            await ready(page, BASE, 'map');
            await page.waitForSelector('.map-marker');
            await settle(page, 2500);
        },
        act: async (page) => {
            await page.locator('.map-pane .maplibregl-ctrl-zoom-in').click();
            await wait(550);
            await page.locator('.segment-field button[data-value="3d"]').click();
            // Turned by a right drag, so the tilt shows.
            const box = await page.locator('.map-pane .maplibregl-canvas').boundingBox();
            const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
            await page.mouse.move(cx - 120, cy);
            await page.mouse.down({ button: 'right' });
            for (let i = 1; i <= 20; i++) { await page.mouse.move(cx - 120 + i * 3, cy, { steps: 1 }); await wait(45); }
            await page.mouse.up({ button: 'right' });
        },
    },
    {
        caption: '…and on one timeline',
        bars: 1,
        prepare: async (page) => {
            await ready(page, BASE, 'timeline');
            await page.waitForSelector('.timeline-body img');
            await settle(page, 1500);
        },
        act: async (page) => {
            await smoothScroll(page, [VIEW.width / 2 + 100, VIEW.height * 0.4], -900, BAR * 1000 - 200);
        },
    },
    {
        caption: 'Statistics in nine topics',
        bars: 1,
        prepare: async (page) => {
            await ready(page, BASE, 'statistics');
            await page.waitForSelector('.stats-card svg');
            await settle(page, 2000);
        },
        act: async (page) => {
            const cards = page.locator('.stats-card');
            for (let i = 0; i < Math.min(5, await cards.count()); i++) { await cards.nth(i).hover(); await wait(380); }
        },
    },
    {
        caption: 'Colours and their combinations',
        bars: 1,
        prepare: async (page) => {
            await ready(page, BASE, 'statistics/colour');
            await chart(page, 'Colour combinations').locator('.combo-row').first().waitFor();
            await chart(page, 'Main colours').evaluate(el => el.scrollIntoView({ block: 'start' }));
            await settle(page, 1200);
        },
        act: async (page) => {
            const rows = chart(page, 'Colour combinations').locator('.combo-row');
            for (let i = 0; i < 4; i++) { await rows.nth(i).hover(); await wait(300); }
            await chart(page, 'Colour combinations').locator('button.combo-item').first().click();
        },
    },
    stage3D('colour', 'Colour space', 'Your library as a cloud of light'),
    stage3D('places', 'Space and time', 'Home and journeys over the years'),
    {
        // A published share-link gallery: some of its photos chosen to leave.
        caption: 'Take photos out of a published gallery',
        prepare: async (page) => {
            await ready(page, BASE, 'galleries');
            await page.locator('.gal-row', { hasText: 'Mallorca' }).click();
            await page.locator('.gal-photo img').first().waitFor();
            await page.locator('#gal-photos').evaluate(el => el.scrollIntoView({ block: 'center' }));
            await settle(page, 1200);
        },
        act: async (page) => {
            const photos = page.locator('.gal-photo');
            for (let i = 0; i < Math.min(2, await photos.count()); i++) { await wait(350); await photos.nth(i).click(); }
            await wait(450);
            await page.locator('#gal-photos-remove').click();
        },
    },
    {
        caption: 'Move a gallery; its link stays',
        prepare: async (page) => {
            await page.keyboard.press('Escape');
            await page.locator('#gal-move').evaluate(el => el.scrollIntoView({ block: 'center' }));
            await page.locator('#gal-move').click();
            await page.waitForSelector('.dialog input[name="gal-move-to"]');
            await settle(page, 600);
        },
        act: async (page) => {
            await wait(500);
            await page.locator('.dialog .dest-choice', { hasText: 'Family archive' }).locator('input').check();
        },
    },
    {
        // Two phones side by side: the app as a phone shows it, each the real
        // page in a frame of a phone's width.
        caption: 'On your phone, too',
        bars: 1,
        prepare: async (page) => {
            await page.evaluate(() => {
                const el = document.createElement('div');
                el.id = 'supercut-phones';
                Object.assign(el.style, {
                    position: 'fixed', inset: '0', zIndex: 9998, background: 'var(--bg-2)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '36px', paddingBottom: '70px',
                });
                el.innerHTML = ['#folders', '#memories'].map(hash => `<iframe src="/${hash}" style="width:390px;height:760px;border:10px solid var(--fg);border-radius:36px;background:var(--bg)"></iframe>`).join('');
                document.body.appendChild(el);
                // Two phones fit any format, smaller where the page is.
                const fit = Math.min(1, (innerWidth - 40) / 856, (innerHeight - 120) / 780);
                el.style.transform = `scale(${fit})`;
            });
            const frames = page.locator('#supercut-phones iframe');
            // The left phone opens a folder, whose photos fill its screen.
            const folders = frames.nth(0).contentFrame();
            await folders.locator('.dir-item[data-name="Travel"]').first().dblclick();
            await folders.locator('[data-type="image"] img').nth(8).waitFor();
            await frames.nth(1).contentFrame().locator('.sheet-tile img').first().waitFor();
            await settle(page, 2500);
        },
        act: async (page) => {
            const box = await page.locator('#supercut-phones iframe').first().boundingBox();
            await smoothScroll(page, [box.x + box.width / 2, box.y + box.height / 2], 240, BAR * 1000 - 200);
        },
    },
];

// The end: the logo, what it is, where to get it — a layer over the app,
// in its own type and colours.
async function endCard(page) {
    const tagline = LANG === 'de' ? 'Fotos ansehen, sichten und veröffentlichen. Ohne Cloud.' : 'Browse, cull and publish your photos. No cloud.';
    await page.evaluate((tagline) => {
        document.getElementById('supercut-caption')?.remove();
        const el = document.createElement('div');
        Object.assign(el.style, {
            position: 'fixed', inset: '0', zIndex: 10000, background: 'var(--bg)', color: 'var(--fg)',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '20px',
            fontFamily: 'var(--font-sans)',
        });
        el.innerHTML = `<img src="/favicon.svg" alt="" style="width:112px;height:112px">
            <div style="font-size:52px;font-weight:600">Unterlumen</div>
            <div style="font-size:24px;color:var(--fg-2)">${tagline}</div>
            <div style="font:400 26px var(--font-mono);margin-top:8px">huepattl.de/unterlumen</div>`;
        document.body.appendChild(el);
    }, tagline);
    await page.waitForFunction(() => document.querySelector('img[src="/favicon.svg"]')?.complete);
    await wait(300);
}

// The frames Chrome paints, kept only while `on` is true.
async function screencast(page, [w, h]) {
    const cdp = await page.context().newCDPSession(page);
    const frames = [];
    const rec = { on: false, frames, segments: [] };
    cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
        if (rec.on) frames.push({ t: metadata.timestamp, data, seg: rec.segments.length - 1 });
        await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: w, maxHeight: h });
    rec.start = async (seconds) => {
        rec.segments.push({ seconds, t0: Date.now() / 1000 });
        rec.on = true;
        // A static page paints no frame: a pixel that changes its colour
        // at each start makes Chrome paint one.
        await page.evaluate(() => {
            let px = document.getElementById('supercut-nudge');
            if (!px) {
                px = document.createElement('div');
                px.id = 'supercut-nudge';
                Object.assign(px.style, { position: 'fixed', right: '0', bottom: '0', width: '1px', height: '1px', zIndex: 10001, pointerEvents: 'none' });
                document.body.appendChild(px);
            }
            px.style.background = px.style.background === 'rgba(0, 0, 0, 0.01)' ? 'rgba(0, 0, 0, 0.02)' : 'rgba(0, 0, 0, 0.01)';
        });
    };
    rec.stop = () => { rec.on = false; };
    rec.end = () => cdp.send('Page.stopScreencast').catch(() => {});
    return rec;
}

// Writes the film frame by frame: each scene exactly seconds × FPS frames,
// each frame the last one Chrome painted by then. Counting frames rather
// than durations keeps every cut on its bar.
function writeFrames(tmp, rec, name) {
    const dir = path.join(tmp, `frames-${name}`);
    mkdirSync(dir);
    let n = 0;
    rec.segments.forEach((seg, s) => {
        const frames = rec.frames.filter(f => f.seg === s);
        if (!frames.length) throw new Error(`Scene ${s + 1} painted nothing.`);
        // Time counts from the scene's start, not from its first frame:
        // Chrome may still deliver a frame painted before (the viewer
        // loading), which as the start shifted the whole scene into the past.
        const start = seg.t0;
        let at = 0;
        while (at + 1 < frames.length && frames[at + 1].t <= start) at++;
        const count = Math.round(seg.seconds * FPS);
        for (let k = 0; k < count; k++) {
            while (at + 1 < frames.length && frames[at + 1].t - start <= k / FPS) at++;
            writeFileSync(path.join(dir, `${String(n++).padStart(5, '0')}.jpg`), Buffer.from(frames[at].data, 'base64'));
        }
    });
    console.log(`  ${rec.segments.length} cuts on the bars of ${BPM} BPM, ${n} frames, ${(n / FPS).toFixed(1)} s`);
    return path.join(dir, '%05d.jpg');
}

// One film: the scenes in one format and language, then the end card.
async function film(browser, tmp, root, format, lang) {
    LANG = lang;
    FORMAT = format;
    const { css: [width, height], out: size } = FORMATS[format];
    VIEW = { width, height };
    const context = await browser.newContext({
        viewport: VIEW,
        deviceScaleFactor: size[0] / width,
        colorScheme: 'dark',
        locale: LANG === 'de' ? 'de-DE' : 'en-GB',
    });
    await context.addInitScript(() => {
        localStorage.setItem('theme', 'dark');
        localStorage.setItem('warranty-notice-seen', '1');
        localStorage.setItem('sidebar-collapsed', '1'); // the photos get the room
    });
    const page = await context.newPage();
    const rec = await screencast(page, size);
    // Where each scene starts in the film, for the narration (soundtrack.mjs).
    const starts = {};
    let at = 0;
    console.log(`\n  ${format}, ${lang}`);
    for (const scene of scenes) {
        // A scene that fails leaves a picture of where it stood.
        await scene.prepare(page).catch(async (err) => {
            mkdirSync(OUT, { recursive: true });
            await page.screenshot({ path: path.join(OUT, `failed-${format}-${lang}.png`) }).catch(() => {});
            throw new Error(`${scene.caption}: ${err.message}`);
        });
        for (const frame of page.frames()) await showHomePath(frame, root);
        await caption(page, captionText(scene.caption));
        await page.mouse.move(VIEW.width - 2, 2);
        const seconds = (scene.bars || 1) * BAR;
        await rec.start(seconds);
        const started = Date.now();
        await scene.act(page);
        await wait(Math.max(0, seconds * 1000 - (Date.now() - started)));
        rec.stop();
        starts[scene.caption] = at;
        at += seconds;
        console.log(`  ${captionText(scene.caption)}`);
    }
    starts.end = at;
    await endCard(page);
    await rec.start(2 * BAR);
    await wait(2 * BAR * 1000 + 100);
    rec.stop();
    await rec.end();
    await context.close();

    // The silent films, which soundtrack.mjs sets to music and Lyra's voice.
    const dir = path.join(OUT, 'silent');
    mkdirSync(dir, { recursive: true });
    const name = `unterlumen-supercut-${lang}-${format}`;
    const out = path.join(dir, `${name}.mp4`);
    writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({ bars: at / BAR + 2, starts }, null, 1));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', writeFrames(tmp, rec, name),
        '-vf', `scale=${size[0]}:${size[1]}:flags=lanczos,format=yuv420p`,
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-movflags', '+faststart', '-an', out]);
    rmSync(path.join(tmp, `frames-${name}`), { recursive: true, force: true });
    console.log(`  ${path.relative(REPO, out)}`);
}

async function main() {
    const tmp = mkdtempSync(path.join(tmpdir(), 'unterlumen-supercut-'));
    const root = preparePhotos(tmp);
    uprightRun = gatherUpright(root);
    const server = await startServer(tmp, root);
    const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu'] });
    try {
        await seed();
        // SUPERCUT_FILMS=portrait:de,landscape:en names single films instead.
        const films = process.env.SUPERCUT_FILMS
            ? process.env.SUPERCUT_FILMS.split(',').map(f => f.split(':'))
            : FORMAT_LIST.flatMap(format => LANG_LIST.map(lang => [format, lang]));
        for (const [format, lang] of films) await film(browser, tmp, root, format, lang);
    } finally {
        await browser.close();
        server.kill();
        rmSync(tmp, { recursive: true, force: true });
    }
}

main().catch((err) => { console.error(err.message); process.exit(1); });
