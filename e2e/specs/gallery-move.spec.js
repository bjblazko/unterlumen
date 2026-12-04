import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { reindexLibrary } from '../helpers/library.js';
import { waitForAppReady } from '../helpers/wait.js';

// Moving a share-link gallery to another destination that uploads to the
// same place keeps its link (feature doc 2026-09-23-move-gallery-to). The
// two that share an address stand for the per-album destinations of one
// host; the third has another address and is refused, with the reason.
const FOLDER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'photos', 'folder-b');
const LIB_NAME = 'E2E Gallery Move';
const FROM = { slug: 'e2e-move-from', name: 'E2E Move Birthday', siteURL: 'http://127.0.0.1:1' };
const TO = { slug: 'e2e-move-to', name: 'E2E Move Fotoshare', siteURL: 'http://127.0.0.1:1/' };
const OTHER = { slug: 'e2e-move-other', name: 'E2E Move Elsewhere', siteURL: 'http://127.0.0.1:2' };
const SLUGS = [FROM.slug, TO.slug, OTHER.slug];

// Publishing writes into the fixture's sidecars; a run removes what it wrote.
function purgeOwnPublications() {
    for (const f of fs.readdirSync(FOLDER).filter(n => n.endsWith('.xmp')).map(n => path.join(FOLDER, n))) {
        const text = fs.readFileSync(f, 'utf8');
        const cleaned = text.replace(/\s*<rdf:li[^>]*>(?:(?!<\/rdf:li>)[\s\S])*<\/rdf:li>/g,
            li => (SLUGS.some(s => li.includes(`<ul:Channel>${s}</ul:Channel>`)) ? '' : li));
        if (cleaned !== text) fs.writeFileSync(f, cleaned);
    }
}

function sidecarsNaming(slug) {
    return fs.readdirSync(FOLDER).filter(n => n.endsWith('.xmp'))
        .filter(n => fs.readFileSync(path.join(FOLDER, n), 'utf8').includes(`<ul:Channel>${slug}</ul:Channel>`));
}

test.describe('Move a gallery to another destination', () => {
    let libID;
    let postID;

    test.beforeAll(async ({ request }) => {
        test.setTimeout(120_000);
        purgeOwnPublications();
        for (const s of SLUGS) await request.delete(`/api/channels/${s}`).catch(() => {});
        const libs = await (await request.get('/api/library/')).json();
        await Promise.all(libs.filter(l => l.name === LIB_NAME).map(l => request.delete(`/api/library/${l.id}`)));
        const lib = await request.post('/api/library/', { data: { name: LIB_NAME, description: '', sourcePath: 'folder-b' } });
        libID = (await lib.json()).id;
        await reindexLibrary(request, libID);

        for (const d of [FROM, TO, OTHER]) {
            const res = await request.post('/api/channels/', {
                data: {
                    slug: d.slug, name: d.name, format: 'jpeg', quality: 75, exifMode: 'strip',
                    scale: { mode: 'max_dim', maxDimension: 'width', maxValue: 600 },
                    galleryExport: true, siteURL: d.siteURL, outputMode: 'save',
                },
            });
            expect(res.status()).toBe(201);
        }
        const { results } = await (await request.get(`/api/library/search?ids=${libID}&limit=2`)).json();
        const draft = await request.post(`/api/library/${libID}/channels/${FROM.slug}/drafts`, {
            data: { photoIDs: results.map(r => r.id), title: 'Move Me' }, timeout: 30_000,
        });
        const gen = await request.post(`/api/channels/${FROM.slug}/drafts/${(await draft.json()).id}/generate`, {
            data: { publishedAt: '2026-02-01T12:00:00Z' }, timeout: 90_000,
        });
        expect(gen.status()).toBe(200);
        const rows = await (await request.get('/api/channels/galleries')).json();
        postID = rows.find(r => r.channelSlug === FROM.slug).postID;
    });

    test.afterAll(async ({ request }) => {
        if (libID) await request.delete(`/api/library/${libID}`);
        for (const s of SLUGS) await request.delete(`/api/channels/${s}`).catch(() => {});
        purgeOwnPublications();
    });

    test('the gallery moves with its link, its photos name the new destination, and the empty one is offered for deletion', async ({ page, request }) => {
        await page.goto('/#galleries');
        await waitForAppReady(page);
        await page.locator(`.gal-row[data-postid="${postID}"]`).click();
        await page.locator('#gal-move').click();

        const dialog = page.locator('.dialog');
        await expect(dialog).toContainText(`127.0.0.1:1/${postID}/`);
        const target = dialog.locator('.dest-choice', { hasText: TO.name });
        const other = dialog.locator('.dest-choice', { hasText: OTHER.name });
        await expect(other.locator('input')).toBeDisabled();
        await expect(other).toContainText('its galleries have another address');
        await expect(dialog.locator('#gal-move-confirm')).toBeDisabled();
        await target.locator('input').check();
        await dialog.locator('#gal-move-confirm').click();

        await expect(dialog).toHaveCount(0);
        await expect(page.locator('.gal-dest-link')).toHaveText(TO.name);
        await expect(page.locator('.gal-detail-url')).toHaveText(`http://127.0.0.1:1/${postID}/`);
        await expect(page.locator('.gal-move-note')).toContainText(`${FROM.name} has no galleries left.`);

        const rows = await (await request.get('/api/channels/galleries')).json();
        expect(rows.filter(r => r.postID === postID).map(r => r.channelSlug)).toEqual([TO.slug]);
        expect(sidecarsNaming(FROM.slug)).toEqual([]);
        expect(sidecarsNaming(TO.slug)).toHaveLength(2);
        const channels = await (await request.get('/api/channels/')).json();
        expect(channels.some(c => c.slug === FROM.slug)).toBe(true); // never deleted for the owner
    });
});
