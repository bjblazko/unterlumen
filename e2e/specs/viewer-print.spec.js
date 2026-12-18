import { test, expect } from '@playwright/test';
import { waitForAppReady, waitForThumbnailsLoaded } from '../helpers/wait.js';
import { GPS_IMAGE, GPS_PATH, HIF_IMAGE, HIF_PATH } from '../helpers/fixtures.js';

// Print in the viewer prints the open photo alone on the sheet, through the
// system's own print dialog: a hidden frame holds only the photo, and that
// frame is printed. The dialog itself is replaced here by a recorder, which
// notes what each frame would have printed.

async function recordPrints(page) {
    await page.addInitScript(() => {
        if (window === window.top) { window.__prints = []; return; }
        window.print = () => {
            const img = document.querySelector('img');
            window.top.__prints.push({
                src: img?.src, naturalWidth: img?.naturalWidth || 0,
                title: document.title, css: document.querySelector('style')?.textContent || '',
            });
        };
    });
}

const prints = (page) => page.evaluate(() => window.__prints);

async function openInFolder(page, folderPath, name) {
    await page.goto('/#folders');
    await waitForAppReady(page);
    const parts = folderPath.split('/').slice(0, -1);
    for (let i = 0; i < parts.length; i++) {
        await page.locator(`.dir-item[data-name="${parts[i]}"]`).first().dblclick();
        await page.waitForSelector(`.crumb[data-path="${parts.slice(0, i + 1).join('/')}"]`);
    }
    await waitForThumbnailsLoaded(page, 1);
    await page.locator(`[data-name="${name}"]`).dblclick();
    await expect(page.locator('.viewer')).toBeVisible();
}

// The one print, of the photo itself: the viewer's full-size image, loaded.
async function expectPrinted(page, name) {
    await expect.poll(async () => (await prints(page)).length).toBe(1);
    const [p] = await prints(page);
    expect(p.src).toContain('/api/image');
    expect(p.src).toContain(encodeURIComponent(name));
    expect(p.title).toBe(name);
    expect(p.naturalWidth).toBeGreaterThan(0);
}

async function printFromMenu(page) {
    await page.locator('.viewer .menu-btn').click();
    await page.locator('.menu [data-id="print"]').click();
}

test.describe('Print the open photo', () => {
    test('printImage puts one image alone in a frame and prints it', async ({ page }) => {
        await recordPrints(page);
        await page.goto('/#folders');
        await waitForAppReady(page);
        await page.evaluate(() => printImage('/favicon.svg', { title: 'a.jpg', landscape: true }));
        await expect.poll(async () => (await prints(page)).length).toBe(1);
        await page.evaluate(() => printImage('/favicon.svg', { title: 'a.jpg', landscape: true }));
        await expect.poll(async () => (await prints(page)).length).toBe(2);
        for (const p of await prints(page)) {
            expect(p.src).toMatch(/\/favicon\.svg$/);
            expect(p.title).toBe('a.jpg');
            expect(p.css).toContain('size: landscape');
            expect(p.css).toContain('margin: 10mm');
        }
        // The stub fires no afterprint; the second print removed the first frame.
        await expect(page.locator('iframe.print-frame')).toHaveCount(1);
    });

    test('Print in the ⋯ menu prints the open photo', async ({ page }) => {
        await recordPrints(page);
        await openInFolder(page, GPS_PATH, GPS_IMAGE);
        await printFromMenu(page);
        await expectPrinted(page, GPS_IMAGE);
    });

    test('⌘P / Ctrl+P prints the photo, not the page', async ({ page }) => {
        await recordPrints(page);
        await openInFolder(page, GPS_PATH, GPS_IMAGE);
        await page.keyboard.press('ControlOrMeta+p');
        await expectPrinted(page, GPS_IMAGE);
    });

    test('a HEIF photo prints as the JPEG the viewer shows', async ({ page }) => {
        await recordPrints(page);
        await openInFolder(page, HIF_PATH, HIF_IMAGE);
        await printFromMenu(page);
        await expectPrinted(page, HIF_IMAGE);
    });

    // A slow full-size load (a HEIF on the NAS): the image request is held
    // until the test lets it go.
    async function holdImage(page) {
        let release;
        const held = new Promise(r => { release = r; });
        await page.route(/\/api\/image\?/, async (route) => { await held; await route.continue(); });
        return () => release();
    }

    test('a print still loading is dropped when the viewer moves on', async ({ page }) => {
        await recordPrints(page);
        await openInFolder(page, GPS_PATH, GPS_IMAGE);
        const release = await holdImage(page);
        await page.keyboard.press('ControlOrMeta+p');
        await page.keyboard.press('ArrowRight');
        release();
        await page.waitForTimeout(1500);
        expect(await prints(page)).toEqual([]);
    });

    test('asking twice while it loads prints once and says so once', async ({ page }) => {
        await recordPrints(page);
        await openInFolder(page, GPS_PATH, GPS_IMAGE);
        const release = await holdImage(page);
        await page.keyboard.press('ControlOrMeta+p');
        await printFromMenu(page);
        await expect(page.locator('.viewer-activity')).toHaveCount(1);
        release();
        await expect.poll(async () => (await prints(page)).length).toBe(1);
        await page.waitForTimeout(1000);
        expect((await prints(page)).length).toBe(1);
    });
});
