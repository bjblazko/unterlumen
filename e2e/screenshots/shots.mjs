// The screenshots, in README order. Each opens a place and puts it in the
// state worth showing; take.mjs captures it. `name` is the file name.

const IMAGE = '[data-type="image"]';

export async function ready(page, base, hash) {
    await page.goto(`${base}/#${hash}`);
    await page.waitForFunction(() => document.querySelector('.nav-item[aria-current="page"]') && document.querySelector('#app > *'));
}

// Images have loaded when every visible thumbnail has a size.
export async function settle(page, ms = 800) {
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
    await page.waitForFunction(() => [...document.images]
        .filter(img => img.offsetParent && img.loading !== 'lazy')
        .every(img => img.complete), null, { timeout: 20_000 }).catch(() => {});
    await page.waitForTimeout(ms);
}

export async function openFolder(page, name) {
    const dir = page.locator(`.dir-item[data-name="${name}"]`).first();
    await dir.waitFor();
    // Select, then Enter: a double click while the page still settles only
    // selects the folder, and a second one on its name starts renaming it.
    const crumb = page.locator(`.crumb[data-path="${name}"]`); // attached, not visible: a narrow page shortens the crumbs
    if (await page.evaluate(() => matchMedia('(hover: none)').matches)) await dir.tap();
    else { await dir.click(); await page.keyboard.press('Enter'); }
    await crumb.first().waitFor({ state: 'attached' });
    await page.locator(IMAGE).first().waitFor();
}

async function folderWithInfo(page, base) {
    await ready(page, base, 'folders');
    await openFolder(page, 'Travel');
    const rome = page.locator(`${IMAGE}[data-name="${ROME}"]`);
    await rome.click();
    if (!await page.locator('.info-panel.expanded').count()) await page.keyboard.press('i');
    await page.waitForSelector('.info-panel.expanded .maplibregl-canvas');
    // The open panel narrows the grid; scroll once the rows have settled.
    await page.waitForTimeout(500);
    await rome.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await settle(page, 3000);
}

// Selects `count` photos from `first` on, as a person would with Cmd-click.
export async function selectPhotos(page, first, count) {
    const images = page.locator(IMAGE);
    await images.nth(first).click();
    for (let i = 1; i < count; i++) await images.nth(first + i).click({ modifiers: ['ControlOrMeta'] });
}

export async function openLibrary(page, base) {
    await ready(page, base, 'libraries');
    await page.locator('.library-card', { hasText: 'Pictures' }).locator('.lib-open').click();
    await page.waitForSelector('#lib-pane [data-type="dir"], #lib-pane [data-type="image"]');
}

async function selectionDialog(page, base, action) {
    await ready(page, base, 'folders');
    await openFolder(page, 'Travel');
    await selectPhotos(page, 3, 4);
    await page.locator(`.selection-bar [data-action="${action}"]`).click();
    await page.waitForSelector('.dialog');
    await settle(page, 2500);
}

// Things are found in the background after the library is read (with the
// models beside the fixtures, stage.mjs); waits until the totals stop changing.
export async function thingsSettled(base) {
    let last = '', same = 0;
    for (let i = 0; i < 180 && same < 3; i++) {
        const now = await fetch(`${base}/api/library/things`).then(r => r.text()).catch(() => '');
        same = now.length > 2 && now === last ? same + 1 : 0;
        last = now;
        await new Promise(r => setTimeout(r, 1000));
    }
    if (same < 3) throw new Error('No things were found: are the models in e2e/fixtures/.unterlumen-things?');
}

// Types into the search bar and waits for its suggestions.
export async function search(page, words) {
    await page.locator('#search-bar-input').fill(words);
    await page.waitForSelector('#search-bar-list:not([hidden]) [role="option"]');
    await page.waitForTimeout(600);
}

const ROME = '2009-09-08_14-41-41_iPhone_IMG_0311.jpeg';
const FUJI = '2024-07-04_14-09-43_X-T50_DSCF3258.jpeg';
const PARTY_PROFILE = '2025-02-12_21-00-00_party-33.jpg';
const FILTER = { 'scope.filter': JSON.stringify({ libraries: null, from: '2009-01', until: '', models: null, lenses: null, people: [], things: [], kind: 'photo' }) };
const PHONE = { viewport: { width: 390, height: 844 }, scale: 3, phone: true };


// memoriesDay is the day of 2026 whose Memories show the most earlier
// years, so the picture has rows and cards to show; the browser's clock is
// set to it, as the place follows the owner's date.
export async function memoriesDay(base) {
    const sk = await (await fetch(`${base}/api/timeline`)).json();
    const start = Date.parse(sk.start + 'T00:00:00Z');
    const days = new Set(sk.days.flatMap((n, i) => (n > 0 ? ['2026' + new Date(start + i * 86400000).toISOString().slice(4, 10)] : [])));
    let best = { day: '', score: -1 };
    for (const day of days) {
        if (day.endsWith('02-29')) continue;
        const o = await (await fetch(`${base}/api/memories?day=${day}`)).json();
        const score = o.years.length * 10 + o.cards.length;
        if (score > best.score) best = { day, score };
    }
    return best.day;
}

async function openMemories(page, base) {
    await page.clock.setFixedTime(new Date(`${await memoriesDay(base)}T12:00:00`));
    await ready(page, base, 'memories');
    await page.waitForSelector('.sheet-tile img');
    await page.evaluate(() => document.activeElement?.blur());
    await settle(page, 2000);
}

export const shots = [
    {
        name: 'folders',
        take: (page, { base }) => folderWithInfo(page, base),
    },
    {
        name: 'folders-light',
        light: true,
        take: (page, { base }) => folderWithInfo(page, base),
    },
    {
        name: 'viewer',
        take: async (page, { base }) => {
            await ready(page, base, 'folders');
            await openFolder(page, 'Travel');
            await page.locator(`${IMAGE}[data-name="${FUJI}"]`).dblclick();
            await page.waitForSelector('.viewer img');
            await page.keyboard.press('f');
            if (!await page.locator('.info-panel.expanded').count()) await page.keyboard.press('i');
            await settle(page, 2500);
        },
    },
    {
        name: 'people',
        take: async (page, { base }) => {
            await ready(page, base, 'people');
            await page.waitForSelector('.people-card img');
            await settle(page, 2000);
        },
    },
    {
        name: 'people-naming',
        take: async (page, { base, lib }) => {
            await ready(page, base, `people/name/${lib.id}`);
            // A face in profile, with "Is this Kofi?", in view.
            const suggested = page.locator('.people-group', { has: page.locator('.people-accept') }).first();
            await suggested.evaluate(el => el.scrollIntoView({ block: 'center' }));
            await settle(page, 2000);
        },
    },
    {
        name: 'people-person',
        take: async (page, { base }) => {
            await ready(page, base, 'people/person/Mei');
            await page.waitForSelector('.face-tile img');
            await settle(page, 2500);
        },
    },
    {
        name: 'people-mark-face',
        take: async (page, { base }) => {
            await openLibrary(page, base);
            for (const folder of ['Friends', 'party']) {
                await page.locator(`#lib-pane .folder-tile.dir-item[data-name="${folder}"]`).dblclick();
            }
            await page.locator(`#lib-pane ${IMAGE}[data-name="${PARTY_PROFILE}"]`).dblclick();
            await page.waitForSelector('.viewer img');
            if (!await page.locator('.info-panel.expanded').count()) await page.keyboard.press('i');
            await page.locator('.viewer .info-face-mark').click();
            // Her face, turned away in the dark: not found, so framed by hand.
            const area = await page.locator('.face-mark-overlay').boundingBox();
            await page.mouse.move(area.x + area.width * 0.29, area.y + area.height * 0.16);
            await page.mouse.down();
            await page.mouse.move(area.x + area.width * 0.46, area.y + area.height * 0.63, { steps: 5 });
            await page.mouse.up();
            await page.locator('.face-mark-input').fill('Mei');
            await page.evaluate(() => document.activeElement?.blur());
            await settle(page, 1500);
        },
    },
    {
        name: 'organize',
        storage: { 'organize.targets': JSON.stringify([{ path: '2017' }, { path: '2025' }, { path: 'Odds and ends' }]) },
        take: async (page, { base }) => {
            await ready(page, base, 'organize');
            await page.waitForSelector('.organize-source .browse-header');
            await openFolder(page, 'Travel');
            await selectPhotos(page, 6, 3);
            await settle(page, 1500);
        },
    },
    {
        name: 'marked',
        take: async (page, { base }) => {
            await ready(page, base, 'folders');
            await openFolder(page, 'Travel');
            await selectPhotos(page, 10, 4);
            await page.keyboard.press('Delete');
            await page.locator('#mode-wastebin').click();
            await page.waitForSelector('.wastebin-actions');
            await settle(page, 1500);
        },
    },
    {
        // The versions of one photo side by side, the smaller one marked.
        name: 'duplicates',
        take: async (page, { base }) => {
            await ready(page, base, 'duplicates');
            const group = page.locator('.duplicates-group', { hasText: 'DSCF3258-small' });
            await group.waitFor({ timeout: 60_000 });
            await group.locator('.duplicates-version', { hasText: 'DSCF3258-small' }).locator('[data-mark]').click();
            await page.evaluate(() => document.activeElement?.blur());
            await settle(page, 1500);
        },
    },
    {
        // A folder selected, with the info panel's dashboard of it beside the
        // tiles: what it holds, by type, camera and lens, and hour.
        name: 'library',
        take: async (page, { base }) => {
            await openLibrary(page, base);
            // The previews follow the folder names; wait for all four tiles.
            await page.waitForFunction(() => document.querySelectorAll('.folder-tile-mosaic img').length >= 13);
            if (!await page.locator('.info-panel.expanded').count()) await page.keyboard.press('i');
            await page.waitForSelector('.info-panel.expanded');
            await page.locator('.folder-tile[data-name="Travel"]').click();
            await page.waitForSelector('.info-panel.expanded .folder-type-chart');
            await page.evaluate(() => document.activeElement?.blur());
            await settle(page, 2500);
        },
    },
    {
        name: 'library-filter',
        take: async (page, { base }) => {
            await openLibrary(page, base);
            await page.locator('#lib-filter-btn').click();
            const camera = page.locator('.lib-text-filter-select').first();
            await camera.waitFor();
            await camera.selectOption({ index: 1 });
            await page.waitForSelector('#lib-results-pane [data-type="image"]');
            await settle(page, 2000);
        },
    },
    {
        // Sharing is per library (ADR-0047): the switch in Edit library,
        // turned on, with the sentence saying what it writes where.
        name: 'library-sharing',
        take: async (page, { base }) => {
            await openLibrary(page, base);
            await page.locator('.place-header .menu-btn').click();
            await page.locator('.menu [data-id="edit-library"]').click();
            await page.waitForSelector('#lib-edit-share .toggle');
            await page.locator('#lib-edit-share .toggle').click();
            await page.waitForSelector('#lib-edit-share .toggle[data-state="on"]');
            await page.waitForFunction(() => !document.querySelector('#lib-edit-share-hint').textContent.endsWith('\u2026'));
            await page.evaluate(() => document.activeElement?.blur());
            await settle(page, 1000);
        },
    },
    {
        // The overview: a card per topic with its charts small, the topics
        // under Statistics in the sidebar.
        name: 'statistics',
        gpu: true,
        take: async (page, { base }) => {
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await ready(page, base, 'statistics');
            await page.waitForSelector('.stats-card svg');
            await page.waitForSelector('.stats-card .point-stage-canvas');
            await settle(page, 2000);
        },
    },
    {
        // A topic with a lens clicked: its photos in the column beside the charts.
        name: 'statistics-photos',
        take: async (page, { base }) => {
            await ready(page, base, 'statistics/equipment');
            await page.waitForSelector('.stats-chart svg');
            await page.locator('.lens-cell .stats-pickable').first().click();
            await page.waitForSelector('#stats-photos .photo-column-tile img');
            await page.mouse.move(1, 1); // no tooltip in the picture
            await page.evaluate(() => document.activeElement?.blur());
            await settle(page, 2000);
        },
    },
    {
        // Colour combinations beside Main colours, and the wheel to choose
        // one's own, with orange and teal's photos in the column.
        name: 'statistics-colour-combos',
        take: async (page, { base }) => {
            await ready(page, base, 'statistics/colour');
            const chart = title => page.locator('.stats-chart').filter({ has: page.locator('.stats-chart-title', { hasText: new RegExp(`^${title}$`) }) });
            await chart('Colour combinations').locator('.combo-row').first().waitFor();
            await chart('Main colours').evaluate(el => el.scrollIntoView({ block: 'start' }));
            await chart('Colour combinations').locator('button.combo-item').first().click();
            await page.waitForSelector('#stats-photos .photo-column-tile img');
            await chart('Main colours').evaluate(el => el.scrollIntoView({ block: 'start' }));
            await page.mouse.move(1, 1);
            await page.evaluate(() => document.activeElement?.blur());
            await settle(page, 2000);
        },
    },
    ...[
        // The 3D views, each in its topic's Full view with the photos beside it.
        ['statistics-colour-space', 'colour', 'Colour space'],
        ['statistics-exposure-space', 'exposure', 'Exposure space'],
        ['statistics-daylight', 'time', 'Daylight'],
        ['statistics-space-time', 'places', 'Space and time'],
    ].map(([name, topic, title]) => ({
        name,
        gpu: true,
        take: async (page, { base }) => {
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await ready(page, base, `statistics/${topic}`);
            const stage = page.locator('.stats-chart').filter({ has: page.locator('.stats-chart-title', { hasText: new RegExp(`^${title}$`) }) });
            await stage.locator('.point-stage-canvas').waitFor();
            await stage.locator('.stats-stage-btn').click();
            await page.mouse.move(1, 1);
            await page.evaluate(() => document.activeElement?.blur());
            await settle(page, 2500);
        },
    })),
    {
        // The Things topic: what is found most, over time, together, and the
        // photos that are blurred or too dark.
        name: 'statistics-things',
        take: async (page, { base }) => {
            await thingsSettled(base);
            await ready(page, base, 'statistics/things');
            await page.waitForSelector('.stats-chart svg');
            await page.mouse.move(1, 1);
            await settle(page, 2000);
        },
    },
    {
        // A thing chosen in the search bar: its photos, one of them in the
        // info panel with the things found in it.
        name: 'search-things',
        take: async (page, { base }) => {
            await thingsSettled(base);
            await ready(page, base, 'libraries');
            await search(page, 'boat');
            await page.locator('#search-bar-list [role="option"]').first().click();
            const results = page.locator('#lib-results-pane [data-type="image"]');
            await results.first().waitFor();
            await results.nth(Math.min(2, await results.count() - 1)).click();
            if (!await page.locator('.info-panel.expanded').count()) await page.keyboard.press('i');
            await page.waitForSelector('.info-panel.expanded .info-things');
            await page.locator('.info-panel.expanded .info-things').evaluate(el => el.scrollIntoView({ block: 'center' }));
            await page.evaluate(() => document.activeElement?.blur());
            await settle(page, 2000);
        },
    },
    {
        // Three photos of the most frequent thing had it taken away: the
        // library learned to be surer of it (ADR-0066).
        name: 'things-learned',
        take: async (page, { base }) => {
            await thingsSettled(base);
            const lib = (await (await fetch(`${base}/api/library/`)).json())[0].id;
            const [top] = await (await fetch(`${base}/api/library/things`)).json();
            const found = await (await fetch(`${base}/api/library/search?ids=${lib}&thing=${encodeURIComponent(top.thing)}&limit=3`)).json();
            for (const p of found.results) await fetch(`${base}/api/library/${lib}/photo/${p.id}/things/${encodeURIComponent(top.thing)}`, { method: 'DELETE' });
            await ready(page, base, 'statistics/things');
            const card = page.locator('.stats-chart').filter({ has: page.locator('.stats-chart-title', { hasText: /^Learned from your removals$/ }) });
            await card.locator('.things-learned-row').waitFor();
            await card.scrollIntoViewIfNeeded();
            await page.mouse.move(1, 1);
            await settle(page, 1500);
        },
    },
    {
        // The interface in German, as a German browser gets it: the search
        // bar suggests a thing by its German name, and words to search by.
        name: 'german',
        locale: 'de-DE',
        take: async (page, { base }) => {
            await thingsSettled(base);
            await openLibrary(page, base);
            await settle(page, 1500);
            await search(page, 'Boot');
        },
    },
    {
        name: 'memories',
        take: async (page, { base }) => openMemories(page, base),
    },
    {
        name: 'map',
        // The shared filter set, so its conditions stand in the head.
        storage: { 'map-photos-open': '1', ...FILTER },
        take: async (page, { base }) => {
            await ready(page, base, 'map');
            await page.waitForSelector('.map-marker');
            await page.waitForSelector('#map-photos .photo-column-tile img');
            await settle(page, 4000);
        },
    },
    {
        name: 'timeline',
        storage: FILTER,
        take: async (page, { base }) => {
            await ready(page, base, 'timeline');
            await page.waitForSelector('.timeline-tile img');
            // A photo selected, so the info panel shows what a click gives.
            await page.locator('.timeline-tile').nth(3).click();
            await page.evaluate(() => document.activeElement?.blur());
            await settle(page, 2000);
        },
    },
    {
        name: 'rename',
        // The stage's file names start with their date, so a pattern with
        // {original} would show the warning about a date twice.
        storage: { 'rename.pattern': '{YYYY}-{MM}-{DD}_{model}_{seq}' },
        take: (page, { base }) => selectionDialog(page, base, 'rename'),
    },
    {
        name: 'export',
        take: (page, { base }) => selectionDialog(page, base, 'export'),
    },
    {
        name: 'location',
        take: async (page, { base }) => {
            await selectionDialog(page, base, 'location');
            await page.locator('.dialog input').nth(0).fill('41.8986');
            await page.locator('.dialog input').nth(1).fill('12.4769');
            await page.evaluate(() => document.activeElement.blur());
            await settle(page, 2500);
        },
    },
    {
        name: 'galleries',
        take: async (page, { base }) => {
            await ready(page, base, 'galleries');
            await page.waitForSelector('.gal-row');
            await settle(page, 3000);
        },
    },
    {
        // A share-link gallery moving to another destination with the same
        // address; the others say why not.
        name: 'gallery-move',
        take: async (page, { base }) => {
            await ready(page, base, 'galleries');
            await page.locator('.gal-row', { hasText: 'Mallorca' }).click();
            await page.locator('#gal-move').click();
            await page.locator('.dialog .dest-choice', { hasText: 'Family archive' }).locator('input').check();
            await page.evaluate(() => document.activeElement?.blur());
            await settle(page, 1500);
        },
    },
    {
        name: 'website',
        take: async (page, { site }) => {
            await page.goto(`file://${site}/website/site/index.html`);
            await settle(page, 1500);
        },
    },
    {
        name: 'website-album',
        take: async (page, { site }) => {
            await page.goto(`file://${site}/website/site/index.html`);
            await page.locator('a[href*="rhodes"]').first().click();
            await settle(page, 1500);
        },
    },
    {
        name: 'share-link',
        take: async (page, { site }) => {
            const { readdirSync } = await import('node:fs');
            const id = readdirSync(`${site}/friends`).find(d => /^[0-9a-f]{24}$/.test(d));
            await page.goto(`file://${site}/friends/${id}/index.html`);
            await settle(page, 1500);
        },
    },
    {
        name: 'phone-folders',
        ...PHONE,
        take: async (page, { base }) => {
            await ready(page, base, 'folders');
            await openFolder(page, 'Travel');
            await settle(page, 1500);
        },
    },
    {
        name: 'phone-map',
        ...PHONE,
        storage: { 'map-photos-open': '1' },
        take: async (page, { base }) => {
            await ready(page, base, 'map');
            await page.waitForSelector('#map-photos .photo-column-tile img');
            await settle(page, 4000);
        },
    },
    {
        name: 'phone-memories',
        ...PHONE,
        take: async (page, { base }) => openMemories(page, base),
    },
    {
        name: 'phone-timeline',
        ...PHONE,
        take: async (page, { base }) => {
            await ready(page, base, 'timeline');
            await page.waitForSelector('.timeline-tile img');
            await settle(page, 2000);
        },
    },
];
