import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { waitForAppReady } from '../helpers/wait.js';

// A library on a NAS share that is not mounted: the folder picker says so
// beside it, and the server says the folder is not there rather than
// "invalid path", which read like a fault of the app every time.
const PHOTOS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'photos');
const DIR = 'not-there-spec';
const LIB_NAME = 'E2E Unmounted Share';

test.describe('A folder that is not there', () => {
    let libID;

    test.beforeAll(async ({ request }) => {
        fs.mkdirSync(path.join(PHOTOS, DIR), { recursive: true });
        const libs = await (await request.get('/api/library/')).json();
        await Promise.all(libs.filter(l => l.name === LIB_NAME).map(l => request.delete(`/api/library/${l.id}`)));
        const lib = await request.post('/api/library/', { data: { name: LIB_NAME, description: '', sourcePath: DIR } });
        expect(lib.status()).toBe(201);
        libID = (await lib.json()).id;
        fs.rmSync(path.join(PHOTOS, DIR), { recursive: true, force: true }); // the share goes away
    });

    test.afterAll(async ({ request }) => {
        if (libID) await request.delete(`/api/library/${libID}`);
    });

    test('the server says the folder is not there', async ({ request }) => {
        const r = await request.get(`/api/browse/dirs?path=${DIR}/Chronologisch`);
        expect(r.status()).toBe(404);
        expect(await r.text()).toContain(`${DIR}/Chronologisch is not there; if it is on a network share or a disk, connect it`);
        expect((await request.get('/api/browse/dirs?path=../..')).status()).toBe(400);
    });

    test('the folder picker marks the library instead of failing on a click', async ({ page }) => {
        await page.goto('/#organize');
        await waitForAppReady(page);
        await page.evaluate(() => { new FolderPicker().open('', { libraries: true }); }); // not awaited: it resolves on Select
        const row = page.locator('.fp-row', { hasText: LIB_NAME });
        await expect(row).toContainText('is not there — is the share or disk connected?');
        await expect(row).not.toHaveAttribute('data-lib');
    });
});
