import { test, expect } from '@playwright/test';
import { spawn, execFileSync } from 'child_process';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

// Published galleries and website albums hold videos too (ADR-0068): below
// the photos, with a still frame and their length, played in the page. On an
// instance of its own; the pages are served with the strict policy the
// deployment docs recommend.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BINARY = path.resolve(ROOT, '..', 'unterlumen');
const PORT = 8118;
const SITE_PORT = 8119;
const base = `http://127.0.0.1:${PORT}`;
const pages = `http://127.0.0.1:${SITE_PORT}`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.mp4': 'video/mp4' };

// As strict as a careful host is, and what the README asks of one: a video
// needs its own word, or the browser refuses it.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; media-src 'self'; font-src 'self'; connect-src 'self'";

function serve(dir) {
    return http.createServer((req, res) => {
        const file = path.join(dir, decodeURIComponent(new URL(req.url, pages).pathname));
        if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
        const data = fs.readFileSync(file);
        const head = { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Accept-Ranges': 'bytes',
            'Content-Security-Policy': CSP };
        const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
        if (!range) { res.writeHead(200, head).end(data); return; }
        const from = Number(range[1]), to = range[2] ? Number(range[2]) : data.length - 1;
        res.writeHead(206, { ...head, 'Content-Range': `bytes ${from}-${to}/${data.length}` }).end(data.subarray(from, to + 1));
    }).listen(SITE_PORT, '127.0.0.1');
}

test.describe('Videos in galleries', () => {
    test.describe.configure({ mode: 'serial', retries: 0 });
    let home, app, server, libID;
    const outDirs = {};

    test.beforeAll(async ({ request }) => {
        test.setTimeout(120_000);
        try { execFileSync('ffmpeg', ['-version']); } catch { test.skip(true, 'ffmpeg is not installed'); }
        home = fs.mkdtempSync(path.join(os.tmpdir(), 'unterlumen-gallery-videos-'));
        const trip = path.join(home, 'photos', 'trip');
        fs.mkdirSync(trip, { recursive: true });
        const photos = fs.readdirSync(path.join(ROOT, 'fixtures', 'photos', 'folder-b')).filter(n => /\.jpe?g$/i.test(n)).slice(0, 3);
        for (const n of photos) fs.copyFileSync(path.join(ROOT, 'fixtures', 'photos', 'folder-b', n), path.join(trip, n));
        // AVI: a format no browser plays, so the gallery's copy must be another.
        execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=d=3:s=640x360:r=25', '-c:v', 'mpeg4', path.join(trip, 'clip.avi')]);
        const env = { ...process.env, UNTERLUMEN_ROOT_PATH: path.join(home, 'photos'),
            UNTERLUMEN_LIB_DIR: path.join(home, 'data'), UNTERLUMEN_CACHE_DIR: path.join(home, 'cache') };
        for (const k of ['UNTERLUMEN_CHANNELS_DIR', 'UNTERLUMEN_PORT']) delete env[k];
        app = spawn(BINARY, ['-port', String(PORT), '-bind', '127.0.0.1'], { env, stdio: 'ignore' });
        await expect.poll(() => fetch(base + '/api/config').then(r => r.ok, () => false), { timeout: 20_000 }).toBe(true);

        libID = (await (await request.post(base + '/api/library/', { data: { name: 'Trip', description: '', sourcePath: 'trip' } })).json()).id;
        await request.post(`${base}/api/library/${libID}/reindex`, { timeout: 60_000 });
        await expect.poll(async () => (await (await request.get(`${base}/api/library/search?ids=${libID}&limit=9`)).json()).results?.length, { timeout: 30_000 }).toBe(4);
        for (const [slug, kind] of [['share', { galleryExport: true }], ['web', { siteExport: true, siteTitle: 'My albums' }]]) {
            const r = await request.post(base + '/api/channels/', { data: { slug, name: slug, format: 'jpeg', quality: 80, exifMode: 'strip',
                scale: { mode: 'max_dim', maxDimension: 'width', maxValue: 900 }, outputMode: 'save', ...kind } });
            expect(r.ok()).toBe(true);
        }
    });

    test.afterAll(async () => {
        app?.kill();
        server?.close();
        if (home) fs.rmSync(home, { recursive: true, force: true });
    });

    test('photos and a video are collected together and published', async ({ page, request }) => {
        test.setTimeout(90_000);
        await page.goto(base + '/#libraries');
        await page.locator('.library-card', { hasText: 'Trip' }).click();
        await expect(page.locator('.image-item:visible')).toHaveCount(4);

        // A video alone can be added too.
        await page.locator('.image-item[data-name="clip.avi"]:visible').click();
        const add = page.locator('.selection-bar:visible [data-action="collect"]');
        await expect(add).toBeEnabled();
        await add.click();
        await expect(page.locator('.dialog-title, .dialog h2').first()).toHaveText('Add 1 video to a gallery');
        await page.keyboard.press('Escape');

        const { results } = await (await request.get(`${base}/api/library/search?ids=${libID}&limit=9`)).json();
        for (const slug of ['share', 'web']) {
            await request.post(`${base}/api/library/${libID}/channels/${slug}/drafts`, { data: { photoIDs: results.map(r => r.id), title: 'Trip' } });
        }
        await page.goto(base + '/#galleries');
        await expect(page.locator('.gal-row-sub').first()).toHaveText(/3 photos and 1 video collected/);
        await page.locator('.gal-row').first().click();
        await expect(page.locator('.gal-pending-photo .video-badge')).toHaveCount(1);

        const chs = await (await request.get(base + '/api/channels/')).json();
        for (const slug of ['share', 'web']) {
            const draft = (await (await request.get(`${base}/api/channels/${slug}/drafts`)).json())[0];
            const text = await (await request.post(`${base}/api/channels/${slug}/drafts/${draft.id}/generate`, { data: {}, timeout: 60_000 })).text();
            const done = JSON.parse(text.split('\n').filter(l => l.includes('"complete"')).pop().slice('data: '.length));
            expect(done.results.filter(r => r.error)).toEqual([]);
            outDirs[slug] = slug === 'web' ? path.join(chs.find(c => c.slug === slug).outputDir, 'site') : done.galleryPath;
        }
        await page.goto(base + '/#libraries');
        await page.goto(base + '/#galleries');
        await expect(page.locator('.gal-row-sub').filter({ hasText: '3 photos and 1 video' })).toHaveCount(2);
        await page.locator(`.gal-row[data-postid="${path.basename(outDirs.share)}"]`).click();
        await expect(page.locator('.gal-photo .video-badge')).toHaveText('0:03');
    });

    for (const slug of ['share', 'web']) {
        test(`the ${slug} page shows the video below the photos and plays it`, async ({ page }) => {
            const errors = [];
            page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) errors.push(m.text()); });
            server = serve(outDirs[slug]);
            const dir = slug === 'web' ? `albums/${fs.readdirSync(path.join(outDirs.web, 'albums'))[0]}/` : '';
            if (slug === 'web') {
                await page.goto(`${pages}/index.html`);
                await expect(page.locator('.album-meta')).toContainText('3 photos · 1 video');
            }
            await page.goto(`${pages}/${dir}index.html`);
            const tiles = page.locator('#gallery figure');
            await expect(tiles).toHaveCount(4);
            await expect(page.locator('#videos h2')).toHaveText('Videos');
            await expect(page.locator('.video-jump')).toHaveText('1 video');
            await expect(page.locator('.photo-count, .album-counts')).toHaveText('3 photos · 1 video');
            const video = page.locator('#videos figure');
            await expect(video.locator('.video-mark')).toHaveText('0:03');
            await expect.poll(() => video.locator('img').evaluate(i => i.naturalWidth)).toBe(640);
            // Read like a comic: 1 and 2 beside each other, equally high, 3 below 1.
            const [one, two, last] = [await tiles.nth(0).boundingBox(), await tiles.nth(1).boundingBox(), await tiles.nth(2).boundingBox()];
            expect(two.x).toBeGreaterThan(one.x + one.width);
            expect(Math.abs(two.y - one.y)).toBeLessThan(1);
            expect(Math.abs(two.height - one.height)).toBeLessThan(2);
            expect(Math.abs(last.x - one.x)).toBeLessThan(1);
            expect(last.y).toBeGreaterThan(one.y + one.height);
            expect((await video.boundingBox()).y).toBeGreaterThan(last.y + last.height);
            if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${slug}.png`, fullPage: true });

            const player = page.locator('#lb-video');
            await video.click();
            await expect(player).toBeVisible();
            await expect(page.locator('#lb-img')).toBeHidden();
            await expect.poll(() => player.evaluate(v => v.error?.message || v.currentTime > 0)).toBe(true);
            await expect(page.locator('#lb-counter')).toHaveText('4 / 4');
            if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${slug}-player.png` });

            // On to the first photo: the video stops and is let go of.
            await page.locator('#lb-next').click();
            await expect(page.locator('#lb-img')).toBeVisible();
            await expect(player).toBeHidden();
            expect(await player.evaluate(v => v.paused && !v.hasAttribute('src'))).toBe(true);
            // Back with the arrow: it waits to be played.
            await page.keyboard.press('ArrowLeft');
            await expect(player).toBeVisible();
            expect(await player.evaluate(v => v.paused)).toBe(true);
            await page.keyboard.press('Escape');
            await expect(page.locator('#lb')).toBeHidden();

            // On a phone the page is one column, and the arrows stay with a video.
            await page.setViewportSize({ width: 390, height: 800 });
            await video.scrollIntoViewIfNeeded();
            if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${slug}-phone.png` });
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
            expect(errors).toEqual([]);
            await new Promise(r => { server.closeAllConnections(); server.close(r); });
            server = null;
        });
    }
});
