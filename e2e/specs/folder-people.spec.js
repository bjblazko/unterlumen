import { test, expect } from '@playwright/test';
import { waitForAppReady } from '../helpers/wait.js';
import { openInfoPanel } from '../helpers/info-panel.js';

// Who is in a folder's photos, in the info panel (feature doc
// 2026-12-21-people-of-a-folder). The e2e server has no face recognition,
// so the test answers for the library; the query itself is tested in Go.

const LIB = 'lib-1';
const PEOPLE = [
  { name: 'Anna', photos: 12, face: 1 },
  { group: 0, photos: 3, face: 2 },
  { name: 'Ben', photos: 1, face: 3 },
];

async function fakeFolderPeople(page, people, asked = []) {
  await page.route('**/api/library/detect?*', r => r.fulfill({ json: { libraries: [{ id: LIB, name: 'Family', path: 'in/library' }] } }));
  await page.route(`**/api/library/${LIB}/people/folder?*`, r => {
    asked.push(new URL(r.request().url()).searchParams.get('path'));
    return r.fulfill({ json: people });
  });
  await page.route(`**/api/library/${LIB}/face/*`, r => r.fulfill({ status: 404 }));
}

async function selectFolder(page) {
  await page.goto('/#folders');
  await waitForAppReady(page);
  await openInfoPanel(page);
  await page.locator('.folder-tile.dir-item[data-name="folder-a"]').click();
  await expect(page.locator('.info-panel.expanded')).toContainText('Contents');
}

test.describe('People of a folder', () => {
  test('shows the named with their photos, and the groups too with All', async ({ page }) => {
    const asked = [];
    await fakeFolderPeople(page, PEOPLE, asked);
    await selectFolder(page);

    const box = page.locator('.folder-people');
    await expect(box.locator('.info-face')).toHaveText([/Anna\s*12 photos/, /Ben\s*1 photo$/]);
    expect(asked).toEqual(['in/library']);
    await expect(box.locator('[data-mode="named"] .count')).toHaveText('2');
    await expect(box.locator('[data-mode="all"] .count')).toHaveText('3');

    await box.locator('[data-mode="all"]').click();
    await expect(box.locator('.info-face')).toHaveText([/Anna/, /No name yet\s*3 photos/, /Ben/]);
    await expect(box.locator('a.info-face').nth(0)).toHaveAttribute('href', '#people/person/Anna');
    await expect(box.locator('a.info-face').nth(1)).toHaveAttribute('href', `#people/name/${LIB}/group/0`);

    // The choice, and a folded section, are kept.
    await selectFolder(page);
    await expect(box.locator('[data-mode="all"]')).toHaveAttribute('aria-pressed', 'true');
    await box.locator('.info-section-title').click();
    await expect(box.locator('.info-section-body')).toBeHidden();
  });

  test('says when nobody is named, and shows a long list in two steps', async ({ page }) => {
    await fakeFolderPeople(page, Array.from({ length: 20 }, (_, i) => ({ group: i, photos: 20 - i, face: i + 1 })));
    await selectFolder(page);
    const box = page.locator('.folder-people');
    await expect(box).toContainText('Nobody in this folder is named yet.');
    await box.locator('[data-mode="all"]').click();
    await expect(box.locator('.info-face')).toHaveCount(12);
    await box.locator('.folder-people-more').click();
    await expect(box.locator('.info-face')).toHaveCount(20);
  });

  test('a folder without faces has no People section', async ({ page }) => {
    const asked = [];
    await fakeFolderPeople(page, [], asked);
    await selectFolder(page);
    await expect.poll(() => asked.length).toBe(1);
    await expect(page.locator('.folder-people')).toHaveCount(0);
  });
});
