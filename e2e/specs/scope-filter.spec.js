import { test, expect } from '@playwright/test';
import { waitForAppReady } from '../helpers/wait.js';

// The shared filter of the Map, Statistics and the Timeline (ADR-0050): a
// choice made in one place stands in the others, survives a reload, and
// Reset takes it away everywhere. On a phone it folds behind Filter.

const EMPTY_STYLE = {
    version: 8,
    sources: {},
    layers: [{ id: 'ground', type: 'background', paint: { 'background-color': '#dddddd' } }],
};

const PLACES = [
    { hash: '#map', root: '.map-pane' },
    { hash: '#statistics', root: '.stats-place' },
    { hash: '#timeline', root: '.timeline-place' },
];

async function open(page, place) {
    await page.goto(`/${place.hash}`);
    await waitForAppReady(page);
    await expect(page.locator(place.root)).toBeVisible({ timeout: 20_000 });
}

function chips(page, place) {
    return page.locator(`${place.root} .scope-filter-chips .lib-filter-chip`);
}

test.describe('Shared filter', () => {
    test.beforeEach(async ({ page }) => {
        await page.route('https://tiles.openfreemap.org/**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(EMPTY_STYLE) }));
        await page.addInitScript(() => {
            if (!sessionStorage.getItem('scope-spec')) {
                localStorage.removeItem('scope.filter');
                sessionStorage.setItem('scope-spec', '1');
            }
        });
    });

    test('a choice made on the Map stands in Statistics and the Timeline, survives a reload, and Reset takes it everywhere', async ({ page }) => {
        const [map, stats, timeline] = PLACES;
        await open(page, map);
        await expect(chips(page, map)).toHaveCount(0);
        await page.locator(`${map.root} .scope-filter-toggle`).click();
        const panel = page.locator('.scope-filter-panel:visible');
        await expect(panel.locator('.scope-filter-reset')).toBeHidden();
        await panel.locator('.scope-filter-kind').selectOption('video');
        await expect(chips(page, map)).toHaveText([/Kind: Videos/]);
        await expect(panel.locator('.scope-filter-reset')).toBeVisible();

        for (const place of [stats, timeline]) {
            await open(page, place);
            await expect(chips(page, place)).toHaveText([/Kind: Videos/]);
        }
        await page.reload();
        await waitForAppReady(page);
        await expect(chips(page, timeline)).toHaveText([/Kind: Videos/]);

        await page.locator(`${timeline.root} .scope-filter-toggle`).click();
        await page.locator('.scope-filter-panel:visible .scope-filter-reset').click();
        await expect(chips(page, timeline)).toHaveCount(0);
        await open(page, map);
        await expect(chips(page, map)).toHaveCount(0);
        await page.locator(`${map.root} .scope-filter-toggle`).click();
        await expect(page.locator('.scope-filter-panel:visible .scope-filter-kind')).toHaveValue('');
    });

    test.describe('on a phone', () => {
        test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });

        test('the filter folds behind Filter, and sets and resets as on the desk', async ({ page }) => {
            const [map, stats] = PLACES;
            await open(page, map);
            const panel = page.locator('.scope-filter-panel');
            await expect(panel.locator('.scope-filter-kind')).toBeHidden();
            const toggle = page.locator(`${map.root} .scope-filter-toggle`);
            await expect(toggle).toBeVisible();
            await toggle.click();
            await page.locator('.scope-filter-panel:visible .scope-filter-kind').selectOption('photo');
            await expect(chips(page, map)).toHaveText([/Kind: Photos/]);

            await open(page, stats);
            await expect(chips(page, stats)).toHaveText([/Kind: Photos/]);
            await page.locator(`${stats.root} .scope-filter-toggle`).click();
            await page.locator('.scope-filter-panel:visible .scope-filter-reset').click();
            await expect(chips(page, stats)).toHaveCount(0);
        });
    });
});
