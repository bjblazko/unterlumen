import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { NO_GPS_IMAGE } from '../helpers/fixtures.js';
import { reindexLibrary } from '../helpers/library.js';
import { waitForAppReady } from '../helpers/wait.js';

// Turning a photo in the viewer (ADR-0065): R turns it right, Shift+R and the
// ⋯ menu left. It changes the file, so it works on a copy in a folder of its
// own, which is also a library — whose folder is not the served one, so a
// path relative to the library would name the wrong file.
const PHOTOS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'photos');
const DIR = 'rotate-spec';
const NAME = 'turn-me.jpeg';
const LIB_NAME = 'E2E Rotate';

// The size of the photo on screen as the browser shows it, its EXIF
// orientation applied.
async function shownSize(img) {
    await expect(img).toHaveJSProperty('complete', true);
    return img.evaluate(el => `${el.naturalWidth}x${el.naturalHeight}`);
}

function swapped(size) {
    const [w, h] = size.split('x');
    return `${h}x${w}`;
}

async function expectShown(img, size) {
    await expect.poll(() => img.evaluate(el => `${el.naturalWidth}x${el.naturalHeight}`), { timeout: 15_000 }).toBe(size);
}

test.describe('Rotate a photo', () => {
    test.describe.configure({ mode: 'serial' });
    let libID;

    test.beforeAll(async ({ request }) => {
        fs.mkdirSync(path.join(PHOTOS, DIR), { recursive: true });
        fs.copyFileSync(path.join(PHOTOS, 'folder-b', NO_GPS_IMAGE), path.join(PHOTOS, DIR, NAME));
        const libs = await (await request.get('/api/library/')).json();
        await Promise.all(libs.filter(l => l.name === LIB_NAME).map(l => request.delete(`/api/library/${l.id}`)));
        const lib = await request.post('/api/library/', { data: { name: LIB_NAME, description: '', sourcePath: DIR } });
        expect(lib.status()).toBe(201);
        libID = (await lib.json()).id;
        await reindexLibrary(request, libID);
    });

    test.afterAll(async ({ request }) => {
        if (libID) await request.delete(`/api/library/${libID}`);
        fs.rmSync(path.join(PHOTOS, DIR), { recursive: true, force: true });
    });

    test('POST /api/rotate refuses a turn that is not 1, 2 or 3 quarters', async ({ request }) => {
        const res = await request.post('/api/rotate', { data: { path: `${DIR}/${NAME}`, quarters: 4 } });
        expect(res.status()).toBe(400);
    });

    test('R turns the photo in Folders right, the menu turns it back, and both survive reopening', async ({ page }) => {
        await page.goto('/#folders');
        await waitForAppReady(page);
        await page.locator(`[data-type="dir"][data-name="${DIR}"]`).dblclick();
        await page.locator(`[data-type="image"][data-name="${NAME}"]`).dblclick();
        const img = page.locator('.viewer-image-container img');
        const before = await shownSize(img);

        const turned = page.waitForResponse(r => r.url().endsWith('/api/rotate') && r.status() === 200);
        await page.keyboard.press('r');
        await turned;
        await expectShown(img, swapped(before));

        // Closed and opened again, the viewer and the tile show it turned.
        await page.keyboard.press('Escape');
        await page.locator(`[data-type="image"][data-name="${NAME}"]`).dblclick();
        await expectShown(page.locator('.viewer-image-container img'), swapped(before));

        await page.locator('.viewer .menu-btn').click();
        await page.locator('.menu .menu-item[data-id="rotate-left"]').click();
        await expectShown(page.locator('.viewer-image-container img'), before);
    });

    test('in a library, the turn reaches the file under the served folder and the library\'s thumbnail', async ({ page, request }) => {
        await page.goto('/#libraries');
        await waitForAppReady(page);
        await page.locator('.library-card', { hasText: LIB_NAME }).locator('.lib-open').click();
        const tile = page.locator(`#lib-pane [data-name="${NAME}"]`);
        await tile.dblclick();
        // The viewer shows the library's preview first, so only the shape is compared.
        const img = page.locator('.viewer-image-container img');
        const before = await shownSize(img);
        const shape = (size) => { const [w, h] = size.split('x').map(Number); return w > h ? 'landscape' : 'portrait'; };

        const sent = page.waitForRequest(r => r.url().endsWith('/api/rotate'));
        await page.keyboard.press('Shift+R');
        expect((await sent).postDataJSON()).toEqual({ path: `${DIR}/${NAME}`, quarters: 3 });
        await expect.poll(async () => shape(await img.evaluate(el => `${el.naturalWidth}x${el.naturalHeight}`)), { timeout: 15_000 })
            .toBe(shape(before) === 'landscape' ? 'portrait' : 'landscape');

        // The library's index has the new content: its thumbnail is turned too.
        const { results } = await (await request.get(`/api/library/search?ids=${libID}&limit=5`)).json();
        const thumb = await page.evaluate(async (url) => {
            const bmp = await createImageBitmap(await (await fetch(url)).blob());
            return `${bmp.width}x${bmp.height}`;
        }, `/api/library/${libID}/thumb/${results[0].id}`);
        expect(shape(thumb)).not.toBe(shape(before));
    });
});
