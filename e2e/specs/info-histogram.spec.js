import { test, expect } from '@playwright/test';
import { openInfoPanel } from '../helpers/info-panel.js';
import { waitForAppReady, waitForThumbnailsLoaded } from '../helpers/wait.js';
import { GPS_IMAGE, navigateToFolder } from '../helpers/fixtures.js';

// The info panel opens with the photo's histogram and what it says about
// tones and colours (feature doc 2026-12-11).

test.describe('Histogram in the info panel', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/#folders');
        await page.evaluate(() => {
            localStorage.removeItem('info-histogram-mode');
            localStorage.removeItem('info-collapsed-sections');
        });
        await page.goto('/#folders');
        await waitForAppReady(page);
        await navigateToFolder(page, 'folder-b');
        await waitForThumbnailsLoaded(page, 1);
        await page.locator(`[data-name="${GPS_IMAGE}"]`).click();
        await openInfoPanel(page);
    });

    test('shows the brightness curve and the readings, and RGB on request, remembered', async ({ page }) => {
        const panel = page.locator('.info-panel.expanded:visible').first();
        await expect(panel.locator('svg.info-histogram path.hist-luma')).toBeVisible({ timeout: 15_000 });
        const labels = (await panel.locator('.info-section:has([data-section="Histogram"]) .info-label').allInnerTexts())
            .map(l => l.trim());
        for (const l of ['Brightness', 'Contrast', 'Tonal range', 'Clipped', 'Colourfulness', 'Colour cast', 'Main colours']) {
            expect(labels).toContain(l);
        }

        await panel.locator('.info-histogram-mode button[data-mode="rgb"]').click();
        await expect(panel.locator('svg.info-histogram path')).toHaveCount(3);
        await expect.poll(() => page.evaluate(() => localStorage.getItem('info-histogram-mode'))).toBe('rgb');

        await page.reload();
        await waitForAppReady(page);
        await navigateToFolder(page, 'folder-b');
        await waitForThumbnailsLoaded(page, 1);
        await page.locator(`[data-name="${GPS_IMAGE}"]`).click();
        await openInfoPanel(page);
        await expect(page.locator('.info-panel.expanded:visible svg.info-histogram path.hist-r')).toBeVisible({ timeout: 15_000 });
    });

    test('reads known pixels right', async ({ page }) => {
        const r = await page.evaluate(() => {
            const pixels = (colours) => {
                const d = new Uint8ClampedArray(colours.length * 4);
                colours.forEach(([r, g, b], i) => d.set([r, g, b, 255], i * 4));
                return d;
            };
            const fill = (n, c) => Array.from({ length: n }, () => c);
            const bw = analysePixels(pixels([...fill(50, [0, 0, 0]), ...fill(50, [255, 255, 255])]));
            const grey = analysePixels(pixels(fill(100, [128, 128, 128])));
            const sunset = analysePixels(pixels([...fill(70, [230, 140, 40]), ...fill(30, [40, 60, 160])]));
            return { bw, grey, sunset };
        });
        expect(r.bw.clippedShadows).toBeCloseTo(0.5);
        expect(r.bw.clippedHighlights).toBeCloseTo(0.5);
        expect(r.bw.contrastWord).toBe('High');
        expect(r.bw.colourfulWord).toBe('None (black and white)');
        expect(r.grey.contrastWord).toBe('Low');
        expect(r.grey.cast).toBe('Neutral');
        expect(r.grey.key).toBe('Balanced');
        expect(r.sunset.cast).toBe('Warm');
        expect(r.sunset.colours.map(c => Math.round(c.share * 100))).toEqual([70, 30]);
        expect(['orange', 'amber']).toContain(HUE(r.sunset.colours[0].h));
        expect(['blue', 'violet', 'sky blue']).toContain(HUE(r.sunset.colours[1].h));
    });
});

const HUES = ['red', 'orange', 'amber', 'yellow', 'green', 'emerald', 'teal', 'sky blue', 'blue', 'violet', 'purple', 'pink'];
function HUE(h) { return HUES[Math.floor(h / 30) % 12]; }
