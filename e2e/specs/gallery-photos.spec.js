import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { reindexLibrary } from '../helpers/library.js';
import { waitForAppReady } from '../helpers/wait.js';

// A published share-link gallery shows its photos on its page, and photos
// can be taken out: off the page, out of the download and the folder, out
// of the photos' sidecars. Deleting an original never did that.
const FOLDER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'photos', 'folder-b');
const SLUG = 'e2e-gallery-photos';
const LIB_NAME = 'E2E Gallery Photos';

function purgeOwnPublications() {
    for (const f of fs.readdirSync(FOLDER).filter(n => n.endsWith('.xmp')).map(n => path.join(FOLDER, n))) {
        const text = fs.readFileSync(f, 'utf8');
        const cleaned = text.replace(/\s*<rdf:li[^>]*>(?:(?!<\/rdf:li>)[\s\S])*<\/rdf:li>/g,
            li => (li.includes(`<ul:Channel>${SLUG}</ul:Channel>`) ? '' : li));
        if (cleaned !== text) fs.writeFileSync(f, cleaned);
    }
}

test.describe('Photos of a gallery', () => {
    let libID, postID, outDir;

    test.beforeAll(async ({ request }) => {
        test.setTimeout(120_000);
        purgeOwnPublications();
        await request.delete(`/api/channels/${SLUG}`).catch(() => {});
        const libs = await (await request.get('/api/library/')).json();
        await Promise.all(libs.filter(l => l.name === LIB_NAME).map(l => request.delete(`/api/library/${l.id}`)));
        libID = (await (await request.post('/api/library/', { data: { name: LIB_NAME, description: '', sourcePath: 'folder-b' } })).json()).id;
        await reindexLibrary(request, libID);
        await request.post('/api/channels/', {
            data: {
                slug: SLUG, name: 'E2E Gallery Photos', format: 'jpeg', quality: 70, exifMode: 'strip',
                scale: { mode: 'max_dim', maxDimension: 'width', maxValue: 500 }, galleryExport: true, outputMode: 'save',
            },
        });
        const { results } = await (await request.get(`/api/library/search?ids=${libID}&limit=3`)).json();
        const draft = await request.post(`/api/library/${libID}/channels/${SLUG}/drafts`, { data: { photoIDs: results.map(r => r.id), title: 'Three Photos' } });
        const gen = await request.post(`/api/channels/${SLUG}/drafts/${(await draft.json()).id}/generate`, {
            data: { publishedAt: '2026-03-01T12:00:00Z' }, timeout: 90_000,
        });
        expect(gen.status()).toBe(200);
        // The ID from this publish: folders of earlier runs stay in the
        // output folder (deleting a destination keeps its output) with the
        // same date, so "the first gallery of the destination" was one of
        // them half the time, with a photo already taken out.
        const done = (await gen.text()).split('\n').filter(l => l.startsWith('data: ') && l.includes('"complete"')).pop();
        postID = JSON.parse(done.slice('data: '.length)).postID;
        const chs = await (await request.get('/api/channels/')).json();
        outDir = path.join(chs.find(c => c.slug === SLUG).outputDir, postID);
    });

    test.afterAll(async ({ request }) => {
        if (libID) await request.delete(`/api/library/${libID}`);
        await request.delete(`/api/channels/${SLUG}`).catch(() => {});
        if (outDir) fs.rmSync(outDir, { recursive: true, force: true });
        purgeOwnPublications();
    });

    test('a photo taken out leaves the page, the download, the folder and its sidecar', async ({ page }) => {
        await page.goto('/#galleries');
        await waitForAppReady(page);
        await page.locator(`.gal-row[data-postid="${postID}"]`).click();
        const photos = page.locator('#gal-photos .gal-photo');
        await expect(photos).toHaveCount(3);

        const file = await photos.first().getAttribute('data-file');
        await photos.first().click();
        await page.locator('#gal-photos-remove').click();
        const dialog = page.locator('.dialog');
        await expect(dialog).toContainText('The originals stay where they are.');
        await dialog.getByRole('button', { name: 'Take out' }).click();

        await expect(page.locator('#gal-photos .gal-photo')).toHaveCount(2, { timeout: 15_000 });
        const state = JSON.parse(fs.readFileSync(path.join(outDir, 'gallery.json'), 'utf8'));
        expect(state.photos.map(p => p.filename)).not.toContain(file);
        expect(state.photoCount).toBe(2);
        expect(fs.existsSync(path.join(outDir, file))).toBe(false);
        expect(fs.readFileSync(path.join(outDir, 'index.html'), 'utf8')).not.toContain(file);
        const sidecars = fs.readdirSync(FOLDER).filter(n => n.endsWith('.xmp'))
            .filter(n => fs.readFileSync(path.join(FOLDER, n), 'utf8').includes(`<ul:Channel>${SLUG}</ul:Channel>`));
        expect(sidecars).toHaveLength(2);
    });
});
