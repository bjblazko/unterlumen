import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { reindexLibrary } from '../helpers/library.js';
import { waitForAppReady } from '../helpers/wait.js';

// A website destination's privacy notice: the owner writes it in the
// destination's settings, publishing makes privacy.html of it and links it
// from every page, and emptying the field takes the page away again.
const SLUG = 'e2e-site-privacy';
const NAME = 'E2E Site Privacy';
const PRIVACY = 'The server that hosts this site keeps its access logs for 7 days.';

async function siteDirOf(request) {
    const list = await (await request.get('/api/channels/')).json();
    return path.join(list.find(c => c.slug === SLUG).outputDir, 'site');
}

async function openDestination(page) {
    await page.goto('/#destinations');
    await waitForAppReady(page);
    await page.locator('.dest-row', { hasText: NAME }).click();
    const field = page.locator('#chf-site-privacy');
    await expect(field).toBeVisible();
    return field;
}

test.describe('Website privacy page', () => {
    let libID;
    let photoID;

    test.beforeAll(async ({ request }) => {
        test.setTimeout(120_000);
        await request.delete(`/api/channels/${SLUG}`).catch(() => {});
        const libs = await (await request.get('/api/library/')).json();
        await Promise.all(libs.filter(l => l.name === NAME).map(l => request.delete(`/api/library/${l.id}`)));
        const lib = await request.post('/api/library/', { data: { name: NAME, description: '', sourcePath: 'folder-b' } });
        expect(lib.status()).toBe(201);
        libID = (await lib.json()).id;
        await reindexLibrary(request, libID);
        const { results } = await (await request.get(`/api/library/search?ids=${libID}&limit=1`)).json();
        photoID = results[0].id;

        const ch = await request.post('/api/channels/', {
            data: {
                slug: SLUG, name: NAME, format: 'jpeg', quality: 75, exifMode: 'strip',
                scale: { mode: 'max_dim', maxDimension: 'width', maxValue: 800 },
                siteExport: true, siteTitle: NAME, siteImprint: 'Jane Doe, Example Street 1', outputMode: 'save',
            },
        });
        expect(ch.status()).toBe(201);
    });

    test.afterAll(async ({ request }) => {
        if (libID) await request.delete(`/api/library/${libID}`);
        const siteDir = await siteDirOf(request).catch(() => null);
        await request.delete(`/api/channels/${SLUG}`).catch(() => {});
        if (siteDir) fs.rmSync(path.dirname(siteDir), { recursive: true, force: true });
    });

    test('the owner\'s text becomes privacy.html, linked from every page, and goes when emptied', async ({ page, request }) => {
        test.setTimeout(120_000);
        const field = await openDestination(page);
        await field.fill(PRIVACY);
        await page.locator('#dest-save').click();
        await expect.poll(async () => {
            const list = await (await request.get('/api/channels/')).json();
            return list.find(c => c.slug === SLUG).sitePrivacy;
        }, { timeout: 8_000 }).toBe(PRIVACY);

        const d = await request.post(`/api/library/${libID}/channels/${SLUG}/drafts`, { data: { photoIDs: [photoID], title: 'Privacy Album' }, timeout: 30_000 });
        expect(d.status()).toBe(200);
        const gen = await request.post(`/api/channels/${SLUG}/drafts/${(await d.json()).id}/generate`, {
            data: { publishedAt: '2026-03-01T12:00:00Z' }, timeout: 90_000,
        });
        expect(gen.status()).toBe(200);

        const siteDir = await siteDirOf(request);
        const privacy = fs.readFileSync(path.join(siteDir, 'privacy.html'), 'utf8');
        expect(privacy).toContain(PRIVACY);
        expect(privacy).toContain('href="legal.html"');
        expect(fs.readFileSync(path.join(siteDir, 'index.html'), 'utf8')).toContain('href="privacy.html"');
        expect(fs.readFileSync(path.join(siteDir, 'legal.html'), 'utf8')).toContain('href="privacy.html"');
        const [album] = fs.readdirSync(path.join(siteDir, 'albums'));
        expect(fs.readFileSync(path.join(siteDir, 'albums', album, 'index.html'), 'utf8')).toContain('href="../../privacy.html"');

        // Emptied in the settings, the page and its links are gone after a rebuild.
        const again = await openDestination(page);
        await expect(again).toHaveValue(PRIVACY);
        await again.fill('');
        await page.locator('#dest-save').click();
        await expect.poll(async () => {
            const list = await (await request.get('/api/channels/')).json();
            return list.find(c => c.slug === SLUG).sitePrivacy ?? '';
        }, { timeout: 8_000 }).toBe('');
        const rebuild = await request.post(`/api/channels/${SLUG}/rebuild-site`, { timeout: 60_000 });
        expect(rebuild.status()).toBe(200);
        await rebuild.text();
        expect(fs.existsSync(path.join(siteDir, 'privacy.html'))).toBe(false);
        expect(fs.readFileSync(path.join(siteDir, 'index.html'), 'utf8')).not.toContain('privacy.html');
    });
});
