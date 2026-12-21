// A gallery's first publish checks and opens the gallery's own address, not
// the destination's start page, which a share-link host answers with 404.
import { test, expect } from '@playwright/test';

test('the first publish of a gallery checks the gallery, not the start page', async ({ page }) => {
    const gallery = 'https://photos.example/abc123/';
    const events = (...evts) => ({ contentType: 'text/event-stream', body: evts.map(e => `data: ${JSON.stringify(e)}\n\n`).join('') });
    let asked;
    await page.route('**/api/channels/share/drafts*', r => r.fulfill({ json: [{ id: 'd1', photos: [{ photoID: 'p' }] }] }));
    await page.route('**/api/channels/share/drafts/d1/generate*', r => r.fulfill(events(
        { complete: true, postID: 'abc123', galleryPath: '/out/abc123', url: gallery, results: [] })));
    await page.route('**/api/channels/share/deploy', r => r.fulfill({ json: { ok: true } }));
    await page.route('**/reachability', r => {
        asked = r.request().postDataJSON().targets[0].url;
        return r.fulfill(events({ reachable: true }, { complete: true }));
    });
    await page.goto('/');
    await page.waitForFunction(() => typeof App !== 'undefined' && App.keyboard);
    await page.evaluate(() => {
        new PublishDialog().open({ channelSlug: 'share', channelName: 'Share', channelHandler: 'rsync', draftID: 'd1', title: 'New', url: 'https://photos.example' });
    });
    await page.locator('#pub-run').click();
    await expect(page.locator('.publish-step[data-step="check"]')).toHaveAttribute('data-state', 'done');
    expect(asked).toBe(gallery);
    await expect(page.locator('.publish-dialog a.btn')).toHaveAttribute('href', gallery);
});
