import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { reindexLibrary } from '../helpers/library.js';
import { navigateToFolder } from '../helpers/fixtures.js';

// A share-link gallery has its own copies, so a photo deleted for good stayed
// online. Marked for deletion says which galleries hold it and asks.
const PHOTOS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'photos');
const NAME = 'e2e-delete-from-gallery';
const FOLDER = path.join(PHOTOS, NAME);
const FILES = ['one.jpg', 'two.jpg', 'three.jpg', 'loose.jpg'];

test.describe.serial('Deleting a photo that is in a gallery', () => {
    let libID, postID, outDir;
    const inGallery = () => JSON.parse(fs.readFileSync(path.join(outDir, 'gallery.json'), 'utf8')).photos.map(p => p.filename);

    test.beforeAll(async ({ request }) => {
        test.setTimeout(120_000);
        fs.rmSync(FOLDER, { recursive: true, force: true });
        fs.mkdirSync(FOLDER);
        const source = fs.readdirSync(path.join(PHOTOS, 'folder-b')).find(n => /\.jpe?g$/i.test(n));
        const pixels = fs.readFileSync(path.join(PHOTOS, 'folder-b', source));
        // A few bytes after the picture make each a photo of its own.
        for (const n of FILES) fs.writeFileSync(path.join(FOLDER, n), Buffer.concat([pixels, Buffer.from(NAME + n)]));

        await request.delete(`/api/channels/${NAME}`).catch(() => {});
        libID = (await (await request.post('/api/library/', { data: { name: NAME, description: '', sourcePath: NAME } })).json()).id;
        await reindexLibrary(request, libID);
        await request.post('/api/channels/', {
            data: {
                slug: NAME, name: NAME, format: 'jpeg', quality: 70, exifMode: 'strip',
                scale: { mode: 'max_dim', maxDimension: 'width', maxValue: 300 }, galleryExport: true, outputMode: 'save',
            },
        });
        const { results } = await (await request.get(`/api/library/search?ids=${libID}&limit=10`)).json();
        const photoIDs = results.filter(r => r.filename !== 'loose.jpg').map(r => r.id);
        expect(photoIDs).toHaveLength(3);
        const draft = await (await request.post(`/api/library/${libID}/channels/${NAME}/drafts`, { data: { photoIDs, title: 'Christmas Eve' } })).json();
        const gen = await request.post(`/api/channels/${NAME}/drafts/${draft.id}/generate`, { data: { publishedAt: '2026-12-24T12:00:00Z' }, timeout: 90_000 });
        const done = (await gen.text()).split('\n').filter(l => l.startsWith('data: ') && l.includes('"complete"')).pop();
        postID = JSON.parse(done.slice('data: '.length)).postID;
        const chs = await (await request.get('/api/channels/')).json();
        outDir = path.join(chs.find(c => c.slug === NAME).outputDir, postID);
    });

    test.afterAll(async ({ request }) => {
        if (libID) await request.delete(`/api/library/${libID}`);
        await request.delete(`/api/channels/${NAME}`).catch(() => {});
        if (outDir) fs.rmSync(outDir, { recursive: true, force: true });
        fs.rmSync(FOLDER, { recursive: true, force: true });
    });

    async function askToDelete(page, name) {
        await page.goto('/#folders');
        await page.waitForSelector('.breadcrumb', { timeout: 10_000 });
        await navigateToFolder(page, NAME);
        await page.locator(`[data-name="${name}"]`).click();
        await page.keyboard.press('Delete');
        await page.locator('#mode-wastebin').click();
        await page.locator('#wb-delete').click();
        await expect(page.locator('#wb-delete-confirm')).toBeVisible();
    }

    test('it can be deleted and stay in the gallery', async ({ page }) => {
        await askToDelete(page, 'one.jpg');
        await expect(page.locator('.wastebin-galleries')).toContainText('Christmas Eve');
        await expect(page.locator('.wastebin-galleries')).toContainText('1 photo');
        await page.locator('#wb-delete-confirm').click();
        await expect.poll(() => fs.existsSync(path.join(FOLDER, 'one.jpg'))).toBe(false);
        expect(inGallery()).toHaveLength(3);
    });

    test('it can leave the gallery too', async ({ page }) => {
        await askToDelete(page, 'two.jpg');
        await page.locator('#wb-delete-everywhere').click();
        await expect.poll(() => fs.existsSync(path.join(FOLDER, 'two.jpg'))).toBe(false);
        const left = inGallery();
        expect(left).toHaveLength(2);
        expect(left.join()).not.toContain('two');
        expect(fs.readdirSync(outDir).join()).not.toContain('two');
    });

    test('Cancel deletes nothing', async ({ page }) => {
        await askToDelete(page, 'three.jpg');
        await page.locator('#wb-delete-cancel').click();
        await expect(page.locator('#wb-delete')).toBeVisible();
        expect(fs.existsSync(path.join(FOLDER, 'three.jpg'))).toBe(true);
        expect(inGallery()).toHaveLength(2);
    });

    test('when it cannot leave the gallery, nothing is deleted', async ({ page }) => {
        await page.route('**/remove-photos', r => r.fulfill({ status: 500, body: 'the host did not answer' }));
        await askToDelete(page, 'three.jpg');
        await page.locator('#wb-delete-everywhere').click();
        await expect(page.locator('.wastebin-delete-error')).toContainText('Nothing was deleted from disk.');
        expect(fs.existsSync(path.join(FOLDER, 'three.jpg'))).toBe(true);
    });

    test('a photo in no gallery is not asked about', async ({ page }) => {
        await askToDelete(page, 'loose.jpg');
        await expect(page.locator('.wastebin-galleries')).toHaveCount(0);
        await expect(page.locator('#wb-delete-everywhere')).toHaveCount(0);
    });
});
