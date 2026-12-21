// folder-people.js — who is in the photos below a folder, in the info panel:
// each person with their face from the folder and in how many of its photos
// they are. The switch Named · All adds the groups of faces that look alike
// and wait for a name. A row leads to the person, or to the group to name.
//
// The faces belong to a library, so a folder in Folders shows them when a
// library covers it, and nothing otherwise.

const FOLDER_PEOPLE_KEY = 'info-folder-people-mode';
const FOLDER_PEOPLE_FIRST = 12;   // rows before "Show all"

class FolderPeople {
    constructor(panel) {
        this._panel = panel;
        this._mode = localStorage.getItem(FOLDER_PEOPLE_KEY) === 'all' ? 'all' : 'named';
        this.reset();
    }

    reset() {
        this._key = null;
        this._lib = null;
        this._people = [];
        this._showAll = false;
    }

    // load reads who is in the folder; the panel draws them once they are
    // there. libId is the library path is in; without one it is a folder in
    // Folders, and the libraries covering it are asked.
    async load(path, libId) {
        this.reset();
        const key = this._key = {};
        try {
            const places = libId ? [{ id: libId, path }] : (await API.detectLibrary(path)).libraries || [];
            for (const place of places) {
                const people = await PeopleAPI.inFolder(place.id, place.path);
                if (this._key !== key) return;
                if (!people.length) continue;
                this._lib = place.id;
                this._people = people;
                break;
            }
        } catch {
            return; // nobody to show: the section stays away
        }
        if (this._people.length && this._panel.folderData) this._panel.render();
    }

    render() {
        if (!this._people.length) return '';
        const named = this._people.filter(p => p.name);
        const shown = this._mode === 'all' ? this._people : named;
        const rows = [this._modeSwitch(named.length, this._people.length)];
        if (!shown.length) rows.push(`<p class="info-label folder-people-note">${escapeHtml(t('Nobody in this folder is named yet.'))}</p>`);
        const first = this._showAll ? shown : shown.slice(0, FOLDER_PEOPLE_FIRST);
        rows.push(...first.map(p => this._row(p)));
        if (first.length < shown.length) {
            rows.push(`<button type="button" class="btn btn-sm folder-people-more">${escapeHtml(t('Show all {n}', { n: formatCount(shown.length) }))}</button>`);
        }
        return `<div class="folder-people">${this._panel.section('People', rows)}</div>`;
    }

    _modeSwitch(named, all) {
        const btn = (mode, label, n) =>
            `<button type="button" data-mode="${mode}" aria-pressed="${this._mode === mode}">${escapeHtml(t(label))} <span class="count">${formatCount(n)}</span></button>`;
        return `<div class="seg folder-people-mode" role="group" aria-label="${escapeHtml(t('People'))}">` +
            btn('named', 'Named', named) + btn('all', 'All', all) + '</div>';
    }

    _row(p) {
        const body = `<span class="info-face-pic"><img src="${PeopleAPI.faceURL(this._lib, p.face)}" alt="" width="40" height="40" loading="lazy"></span>` +
            `<span class="info-value info-face-name${p.name ? '' : ' folder-people-unnamed'}">${escapeHtml(p.name || t('No name yet'))}</span>` +
            `<span class="folder-people-count">${countText(p.photos, 'photo')}</span>`;
        // Naming is work for the computer: on a phone a group leads nowhere.
        if (!p.name && onPhone()) return `<div class="info-face">${body}</div>`;
        const to = p.name ? { view: 'person', id: p.name } : { view: 'group', library: this._lib, id: p.group };
        return `<a class="info-face" href="${escapeHtml(peopleHash(to))}">${body}</a>`;
    }

    attachEvents(container) {
        container.querySelectorAll('.folder-people-mode button').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.dataset.mode === this._mode) return;
                this._mode = btn.dataset.mode;
                this._showAll = false;
                localStorage.setItem(FOLDER_PEOPLE_KEY, this._mode);
                this._panel.render();
            });
        });
        container.querySelector('.folder-people-more')?.addEventListener('click', () => {
            this._showAll = true;
            this._panel.render();
        });
    }
}
