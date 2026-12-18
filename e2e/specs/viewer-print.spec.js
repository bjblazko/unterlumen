import { test, expect } from '@playwright/test';
import { waitForAppReady } from '../helpers/wait.js';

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
});
