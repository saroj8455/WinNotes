/**
 * E2E steps. Each step: { name, js? | node?(ctx), main?: 'close', afterClose?, wait?, expect?(result), shot? }
 * `node` runs in the test process (ctx: fake Google, OUT, clipboard, crypto); `afterClose` runs after the window closed.
 * `js` runs in the renderer; `state` returns a snapshot of the UI used by expectations.
 * The isolated DB starts with the seed: 22 notes in 9 categories (electron/db/seed.ts).
 */
const SEED_NOTES = 22;
const SEED_CATEGORIES = 9;
const BULK = 130; // pushes the collection past the 100-note auto-compact threshold
// Fake Apps Script server started by run.js (tools/e2e/fake-apps-script.js).
const SYNC_URL = process.env.WINNOTES_E2E_SYNC_URL;
const SYNC_SECRET = process.env.WINNOTES_E2E_SYNC_SECRET;
const PASS = 'correct horse battery';
const safetyCopies = (out) =>
  require('node:fs')
    .readdirSync(require('node:path').join(out, 'userdata', 'data', 'backups'))
    .filter((f) => /^before-restore-.*[.]db$/.test(f)).length;

const q = (sel) => `document.querySelector(${JSON.stringify(sel)})`;
const click = (sel) => `(${q(sel)} ? (${q(sel)}.click(), true) : false)`;
/** Clicks the first element matching `sel` whose text contains `text`. */
const clickText = (sel, text) =>
  `(() => { const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.textContent.includes(${JSON.stringify(text)})); if (!el) return false; el.click(); return true; })()`;
const typeInto = (sel, value) =>
  `(() => { const el = ${q(sel)}; if (!el) return false; el.focus(); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`;
/** Opens the "more" menu of a sidebar category and picks an item. */
const categoryMenu = (name, item) => `(() => {
  const li = [...document.querySelectorAll('.cat-list li')].find(l => l.querySelector('.cat-name')?.textContent.trim() === ${JSON.stringify(name)});
  if (!li) return false;
  li.querySelector('.cat-menu-btn').click();
  return new Promise(r => setTimeout(() => {
    const btn = [...document.querySelectorAll('.mat-mdc-menu-item')].find(b => b.textContent.includes(${JSON.stringify(item)}));
    if (btn) btn.click();
    r(!!btn);
  }, 400));
})()`;

const state = `(() => {
  const countText = document.querySelector('.list-count')?.textContent ?? '';
  const catCounts = {};
  document.querySelectorAll('.cat-list .cat-item').forEach(b => {
    const n = b.querySelector('.cat-name')?.textContent.trim();
    if (n) catCounts[n] = Number(b.querySelector('.cat-count')?.textContent ?? -1);
  });
  return {
    cards: [...document.querySelectorAll('.note-card .card-title, .note-row .row-title')].map(e => e.textContent.trim()),
    chips: [...document.querySelectorAll('.note-card .wn-cat-chip')].map(e => e.textContent.trim()),
    total: Number((countText.match(/·\\s*(\\d+)/) || [])[1] ?? -1),
    label: document.querySelector('.list-count strong')?.textContent.trim() ?? null,
    view: document.querySelector('.note-viewport')?.getAttribute('data-view') ?? null,
    viewportItems: document.querySelectorAll('.note-viewport [role=listitem]').length,
    catCounts,
    createOffer: !!document.querySelector('.cat-item.create'),
    picker: document.querySelector('.cat-picker-input')?.value ?? null,
    tooltip: document.querySelector('.wn-note-tooltip')?.innerText ?? null,
    overlay: !!document.querySelector('.wn-loading-overlay'),
    inert: !!document.querySelector('app-root > div')?.hasAttribute('inert'),
    dialog: [...document.querySelectorAll('.mat-mdc-dialog-title')].map(e => e.textContent.trim()).pop() || null,
    focused: String(document.activeElement?.className ?? ''),
    unsaved: !!document.querySelector('.unsaved'),
    editor: !!window.tinymce?.activeEditor,
    tokens: window.tinymce?.activeEditor?.getBody()?.querySelectorAll('.token').length ?? 0,
    styled: getComputedStyle(document.body).fontFamily.startsWith('Inter'),
  };
})()`;
/** Topmost dialog: title + body text. */
const dlg = `(() => ({
  title: [...document.querySelectorAll('.mat-mdc-dialog-title')].map(e => e.textContent.trim()).pop() || null,
  text: [...document.querySelectorAll('.mat-mdc-dialog-content')].map(e => e.innerText.trim()).pop() || '',
}))()`;
/**
 * Waits (polling, max `ms`) until the renderer expression `cond` is truthy; resolves its value.
 * Use for anything behind a loader: fixed waits are flaky on a busy machine.
 */
const until = (cond, ms = 15000) =>
  `new Promise((res) => { const t0 = Date.now(); const tick = () => { const v = (${cond}); if (v || Date.now() - t0 > ${ms}) res(v); else setTimeout(tick, 100); }; tick(); })`;
/** Clicks `sel` as soon as it exists and no loader is showing. */
const clickReady = (sel) =>
  until(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].pop(); if (!b || document.querySelector('.wn-loading-overlay')) return false; b.click(); return true; })()`);
const okReady = clickReady('.wn-btn-ok');
/** Topmost dialog, once one is open and no loader is showing. */
const dlgReady = `${until(`!!document.querySelector('.mat-mdc-dialog-title') && !document.querySelector('.wn-loading-overlay')`)}.then(() => ${dlg})`;
/** `state`, once a dialog is open and no loader is showing. */
// Material moves focus into the dialog after its open animation: wait for that too (some checks assert focus).
const stateReady = `${until(`!!document.querySelector('.mat-mdc-dialog-title') && !document.querySelector('.wn-loading-overlay') && !!document.activeElement?.closest('.mat-mdc-dialog-surface')`)}.then(() => ${state})`;
/** Google backup card state. */
const sync = `(() => {
  const d = (a) => !!document.querySelector('[data-action=' + a + ']')?.disabled;
  return {
    status: (document.querySelector('[data-sync-status]')?.textContent ?? '').split(/\\s+/).join(' ').trim(),
    disabled: { test: d('test'), backup: d('backup'), restore: d('restore') },
    headerBtn: !!document.querySelector('.app-header .sync-btn'),
  };
})()`;
const dash = `(() => ({
  url: location.hash,
  hero: Number((document.querySelector('.hero-value')?.textContent ?? '').replace(/[^0-9]/g, '') || -1),
  kpis: [...document.querySelectorAll('[data-kpi]')].map(e => e.getAttribute('data-kpi')),
  columns: document.querySelectorAll('[data-chart=activity] path.mark').length,
  slots: document.querySelectorAll('[data-chart=activity] rect.hit').length,
  bars: [...document.querySelectorAll('[data-chart=categories] .bar-row')].map(b => b.querySelector('.bar-name-text').textContent.trim() + ':' + b.querySelector('.bar-value').textContent.trim()),
  recent: document.querySelectorAll('.recent-item').length,
  tableRows: document.querySelectorAll('[data-chart=activity] tbody tr').length,
  tooltip: document.querySelector('.wn-note-tooltip')?.innerText ?? null,
  total: Number((document.querySelector('[data-kpi=created] .tile-sub')?.textContent ?? '').replace(/[^0-9]/g, '') || -1),
  delta: !!document.querySelector('.delta'),
  preset: document.querySelector('.presets .mat-button-toggle-checked')?.textContent.trim() ?? null,
  summary: document.querySelector('.range-summary .range-days')?.textContent.trim() ?? null,
  title: document.querySelector('#activity-title')?.textContent.trim() ?? null,
  start: document.querySelector('.range-start')?.value ?? null,
  end: document.querySelector('.range-end')?.value ?? null,
  calendarOpen: !!document.querySelector('.mat-datepicker-content'),
}))()`;
const catNames = (s) => Object.keys(s.catCounts).filter((n) => n !== 'All notes' && n !== 'Uncategorized' && !n.startsWith('Create '));

module.exports = [
  // ── Overview dashboard (landing page) ────────────────
  {
    name: 'lands on Overview with KPIs, activity columns, category bars, recent notes',
    js: dash,
    expect: (d) =>
      d.url === '#/overview' && d.preset === '30 days' && d.total === SEED_NOTES && d.hero > 0 &&
      d.hero < SEED_NOTES && d.delta && d.kpis.length === 5 && d.slots === 30 && d.columns >= 10 &&
      d.bars.length === SEED_CATEGORIES && d.recent === 5 && !!d.start && !!d.end,
    shot: '00-overview',
  },
  {
    name: 'category bars are ranked largest first',
    js: dash,
    expect: (d) => d.bars.map((b) => Number(b.split(':').pop())).every((v, i, a) => i === 0 || a[i - 1] >= v),
  },
  { name: 'scroll to the category bars', js: `(() => { document.querySelector('app-dashboard-page').scrollTop = 99999; return true; })()`, wait: 400, shot: '00c-overview-categories' },
  { name: 'scroll back up', js: `(() => { document.querySelector('app-dashboard-page').scrollTop = 0; return true; })()`, wait: 300 },
  {
    name: 'hover a column',
    js: `(() => { const r = [...document.querySelectorAll('[data-chart=activity] rect.hit')].pop(); r.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true })); return true; })()`,
    wait: 900,
  },
  { name: 'column tooltip: value first, then the day', js: dash, expect: (d) => /^\d+ notes? created\n/.test(d.tooltip ?? ''), shot: '00b-overview-tooltip' },
  {
    name: 'table view lists every day',
    js: `(() => { [...document.querySelectorAll('[data-chart=activity] rect.hit')].pop().dispatchEvent(new MouseEvent('mouseleave', { bubbles: true })); document.querySelector('[data-chart=activity] .table-toggle').click(); return true; })()`,
    wait: 500,
  },
  { name: '30 table rows', js: dash, expect: (d) => d.tableRows === 30 },
  { name: 'back to chart', js: click('[data-chart=activity] .table-toggle'), wait: 400 },

  // ── Date range filter ─────────────────────────────────
  { name: 'preset: All time', js: clickText('.presets .mat-button-toggle-button', 'All time'), wait: 1500 },
  {
    name: 'All time counts every note, no comparison',
    js: dash,
    expect: (d) => d.preset === 'All time' && d.hero === SEED_NOTES && !d.delta && d.slots >= 35 && /per day/.test(d.title),
    shot: '00d-range-all',
  },
  { name: 'preset: 7 days', js: clickText('.presets .mat-button-toggle-button', '7 days'), wait: 1500 },
  { name: '7 day slots', js: dash, expect: (d) => d.preset === '7 days' && d.slots === 7 && /7 days/.test(d.summary) },
  { name: 'preset: This year', js: clickText('.presets .mat-button-toggle-button', 'This year'), wait: 1500 },
  { name: 'long ranges switch to weeks', js: dash, expect: (d) => d.preset === 'This year' && /per (day|week)/.test(d.title) && d.slots >= 1 },
  { name: 'preset: 7 days again', js: clickText('.presets .mat-button-toggle-button', '7 days'), wait: 1500 },
  { name: 'open the Material calendar', js: click('.range-toggle button'), wait: 800 },
  { name: 'calendar is open', js: dash, expect: (d) => d.calendarOpen, shot: '00e-range-calendar' },
  {
    name: 'pick a range in the calendar (first and last selectable day of the month shown)',
    js: `(() => {
      const cells = [...document.querySelectorAll('.mat-calendar-body-cell:not(.mat-calendar-body-disabled)')];
      const a = cells[0], b = cells[cells.length - 1];
      window.__expectDays = Math.round((Date.parse(b.getAttribute('aria-label')) - Date.parse(a.getAttribute('aria-label'))) / 86400000) + 1;
      a.click();
      return new Promise(r => setTimeout(() => { b.click(); r(true); }, 300));
    })()`,
    wait: 1800,
    expect: (r) => r === true,
  },
  {
    name: 'custom range applied: no preset, every panel scoped',
    js: `(() => { const d = ${dash}; d.expectDays = window.__expectDays; return d; })()`,
    expect: (d) =>
      !d.calendarOpen && d.preset === null && d.slots === d.expectDays &&
      d.summary.includes(d.expectDays + (d.expectDays === 1 ? ' day' : ' days')),
    shot: '00f-range-custom',
  },
  { name: 'back to 30 days', js: clickText('.presets .mat-button-toggle-button', '30 days'), wait: 1500 },
  { name: '30 days restored', js: dash, expect: (d) => d.preset === '30 days' && d.slots === 30 },
  { name: 'category bar opens filtered notes', js: clickText('[data-chart=categories] .bar-row', 'Java'), wait: 1500 },
  { name: 'Notes page filtered to Java', js: state, expect: (s) => s.label === 'Java' && s.total >= 2 && s.chips.every((c) => c === 'Java') },
  { name: 'All notes', js: clickText('.cat-item', 'All notes'), wait: 1500 },

  // ── Seed + categories sidebar ─────────────────────────
  {
    name: `seeded: ${SEED_NOTES} notes, ${SEED_CATEGORIES} categories, paper cards view`,
    js: state,
    expect: (s) =>
      s.styled && s.total === SEED_NOTES && s.catCounts['All notes'] === SEED_NOTES &&
      catNames(s).length === SEED_CATEGORIES && s.view === 'cards' && s.chips.length > 0,
    shot: '01-seeded',
  },
  { name: 'filter by Docker', js: clickText('.cat-item', 'Docker'), wait: 1500 },
  {
    name: 'only Docker notes listed',
    js: state,
    expect: (s) => s.label === 'Docker' && s.total === s.catCounts.Docker && s.total >= 2 && s.chips.every((c) => c === 'Docker'),
    shot: '02-filter-docker',
  },
  { name: 'category search "spr"', js: typeInto('.cat-search input', 'spr'), wait: 400 },
  { name: 'only Spring Boot matches', js: state, expect: (s) => catNames(s).join() === 'Spring Boot', shot: '03-cat-search' },
  { name: 'category search miss offers "Create"', js: typeInto('.cat-search input', 'Kubern'), wait: 400 },
  { name: 'create offer shown', js: state, expect: (s) => catNames(s).length === 0 && s.createOffer },
  { name: 'clear category search', js: typeInto('.cat-search input', ''), wait: 400 },
  { name: 'back to All notes', js: clickText('.cat-item', 'All notes'), wait: 900 },

  // ── Create / edit / categorise a note ─────────────────
  { name: 'new note shows blocking loader', js: click('.new-btn'), wait: 150 },
  { name: 'loader overlay visible + page inert', js: state, wait: 900, expect: (s) => s.overlay && s.inert, shot: '04-loader' },
  { name: 'success dialog after create, OK focused', js: stateReady, wait: 100, expect: (s) => /Note created/.test(s.dialog) && s.cards[0] === 'Untitled note' && s.focused.includes('wn-btn-ok') },
  { name: 'close dialog with OK', js: okReady, wait: 2500, expect: (r) => r === true },
  { name: 'fresh note: clean, no category', js: state, wait: 100, expect: (s) => s.editor && !s.unsaved && s.picker === '' },
  {
    name: 'edit title + rich content with code blocks',
    js: `(() => {
      const title = document.querySelector('#note-title');
      title.value = 'Deploy checklist';
      title.dispatchEvent(new Event('input', { bubbles: true }));
      const ed = tinymce.activeEditor;
      ed.setContent('<h2>Steps</h2><p>Copy with <code>rsync</code>:</p>' +
        '<pre class="language-bash"><code>rsync -avz user@vps:/var/www ./backup</code></pre>' +
        '<pre class="language-typescript"><code>const ok: boolean = await verify("./backup");</code></pre>');
      ed.undoManager.add(); ed.dispatch('change');
      return true;
    })()`,
    wait: 1200,
  },
  { name: 'code blocks are syntax highlighted', js: state, wait: 100, expect: (s) => s.tokens > 5 && s.unsaved },
  { name: 'category picker: type "spr"', js: typeInto('.cat-picker-input', 'spr'), wait: 700, shot: '05-picker' },
  { name: 'pick "Spring Boot"', js: clickText('mat-option', 'Spring Boot'), wait: 600, expect: (r) => r === true },
  { name: 'picker shows Spring Boot', js: state, wait: 100, expect: (s) => s.picker === 'Spring Boot' && s.unsaved },
  { name: 'save', js: click('button[type=submit]'), wait: 1200 },
  {
    name: 'saved: success dialog, card carries the category chip',
    js: `(() => { const s = ${state}; const card = [...document.querySelectorAll('.note-card')].find(c => c.textContent.includes('Deploy checklist')); s.cardChip = card?.querySelector('.wn-cat-chip')?.textContent.trim(); return s; })()`,
    wait: 100,
    expect: (s) => /Saved/.test(s.dialog) && s.cardChip === 'Spring Boot' && s.total === SEED_NOTES + 1,
    shot: '06-saved',
  },
  { name: 'OK', js: okReady, wait: 1500 },
  { name: 'saved note is clean', js: state, wait: 100, expect: (s) => !s.unsaved },

  { name: 'delete asks for confirmation, Cancel focused', js: click('.sheet-foot button[color=warn]'), wait: 800 },
  { name: 'delete confirm dialog', js: stateReady, wait: 100, expect: (s) => /Delete note/.test(s.dialog) && s.focused.includes('wn-btn-cancel') },
  { name: 'cancel keeps the note', js: click('.wn-btn-cancel'), wait: 800 },
  { name: 'note still there', js: state, wait: 100, expect: (s) => s.total === SEED_NOTES + 1 },

  // ── Search ────────────────────────────────────────────
  { name: 'search matches text inside code', js: typeInto('.search-field input', 'rsync'), wait: 1000 },
  { name: 'search result', js: state, wait: 100, expect: (s) => s.total >= 2 && s.cards.includes('Deploy checklist') },
  { name: 'search by category name', js: typeInto('.search-field input', 'linkedin'), wait: 1000 },
  { name: 'category-name search result', js: state, wait: 100, expect: (s) => s.total >= 2 && s.chips.includes('LinkedIn') },
  { name: 'search miss', js: typeInto('.search-field input', 'zzz-no-match'), wait: 1000 },
  { name: 'no results', js: state, wait: 100, expect: (s) => s.total === 0 },
  { name: 'clear search', js: typeInto('.search-field input', ''), wait: 1000 },

  // ── Create categories: inline from the picker, and from the sidebar ──
  { name: 'picker: type a new name', js: typeInto('.cat-picker-input', 'Kubernetes'), wait: 700 },
  { name: 'choose "Create Kubernetes"', js: click('mat-option.create-option'), wait: 1200, expect: (r) => r === true },
  { name: 'category created dialog', js: stateReady, wait: 100, expect: (s) => /Category created/.test(s.dialog) },
  { name: 'OK', js: okReady, wait: 900 },
  { name: 'note now in Kubernetes (unsaved)', js: state, wait: 100, expect: (s) => s.picker === 'Kubernetes' && s.unsaved && s.catCounts.Kubernetes === 0 },
  { name: 'save', js: click('button[type=submit]'), wait: 1200 },
  { name: 'saved', js: stateReady, wait: 100, expect: (s) => /Saved/.test(s.dialog) && s.catCounts.Kubernetes === 1 && s.catCounts['Spring Boot'] === 3 },
  { name: 'OK', js: okReady, wait: 1200 },

  { name: 'sidebar "New category" opens a prompt', js: click('.new-cat-btn'), wait: 700 },
  { name: 'prompt dialog', js: stateReady, wait: 100, expect: (s) => /New category/.test(s.dialog) && s.focused.includes('wn-prompt-input'), shot: '07-new-category' },
  { name: 'type a name', js: typeInto('.wn-prompt-input', 'Terraform'), wait: 200 },
  { name: 'create', js: click('.wn-btn-confirm'), wait: 1200 },
  { name: 'created + shown (empty category)', js: stateReady, wait: 100, expect: (s) => /Category created/.test(s.dialog) && s.catCounts.Terraform === 0 },
  { name: 'OK', js: okReady, wait: 900 },
  { name: 'Terraform filter active, empty list', js: `${until(`document.querySelector('.list-count strong')?.textContent.trim() === 'Terraform'`, 8000)}.then(() => ${state})`, wait: 100, expect: (s) => s.label === 'Terraform' && s.total === 0 },
  { name: 'duplicate names are refused', js: click('.new-cat-btn'), wait: 700 },
  { name: 'type existing name', js: typeInto('.wn-prompt-input', 'docker'), wait: 200 },
  { name: 'try to create', js: click('.wn-btn-confirm'), wait: 1200 },
  { name: 'error dialog', js: stateReady, wait: 100, expect: (s) => /Couldn.t create the category/.test(s.dialog), shot: '08-duplicate' },
  { name: 'OK', js: okReady, wait: 900 },

  // ── Delete a category: its notes become uncategorised ──
  {
    name: 'remember Uncategorized count',
    js: `window.__uncat = ${state}.catCounts.Uncategorized; true`,
    wait: 100,
  },
  { name: 'delete Kubernetes from its menu', js: categoryMenu('Kubernetes', 'Delete'), wait: 700, expect: (r) => r === true },
  { name: 'confirm dialog explains notes are kept', js: `(() => { const s = ${state}; s.text = document.querySelector('.mat-mdc-dialog-container')?.innerText ?? ''; return s; })()`, wait: 100, expect: (s) => /Delete category/.test(s.dialog) && /Uncategorized/.test(s.text) },
  { name: 'confirm', js: click('.wn-btn-confirm'), wait: 1200 },
  { name: 'deleted dialog', js: stateReady, wait: 100, expect: (s) => /Category deleted/.test(s.dialog) },
  { name: 'OK', js: okReady, wait: 900 },
  {
    name: 'note moved to Uncategorized, picker cleared',
    js: `(() => { const s = ${state}; s.before = window.__uncat; return s; })()`,
    wait: 100,
    expect: (s) => !('Kubernetes' in s.catCounts) && s.catCounts.Uncategorized === s.before + 1 && s.picker === '',
  },

  // ── Theme ─────────────────────────────────────────────
  { name: 'dark theme', js: click('.app-header button:last-of-type'), wait: 3000, shot: '09-dark' },
  { name: 'dark class applied', js: `document.body.classList.contains('dark-theme')`, wait: 100, expect: (r) => r === true },
  { name: 'back to light', js: click('.app-header button:last-of-type'), wait: 2500 },

  // ── 100+ notes: auto compact, virtual scroll, tooltips ──
  {
    name: `bulk-create ${BULK} notes`,
    js: `(async () => {
      const cats = (await window.api.categories.list()).categories;
      for (let i = 1; i <= ${BULK}; i++) {
        const c = cats[i % cats.length];
        await window.api.notes.create({
          title: 'Bulk note ' + String(i).padStart(3, '0'),
          content: '<p>Generated note number ' + i + ' about ' + c.name + '. Lorem ipsum dolor sit amet, consectetur adipiscing elit.</p>',
          categoryId: i % 7 === 0 ? null : c.id,
        });
      }
      location.reload();
      return true;
    })()`,
    wait: 5000,
    expect: (r) => r === true,
  },
  { name: 'reload keeps index.html in the URL', js: `location.href`, expect: (h) => /index\.html#\/notes$/.test(h) },
  {
    name: 'auto view switched to compact, list is virtualised',
    js: state,
    expect: (s) => s.view === 'compact' && s.total === SEED_NOTES + 1 + BULK && s.viewportItems > 5 && s.viewportItems < 60,
    shot: '10-compact',
  },
  {
    name: 'hover a row',
    js: `(() => { const row = document.querySelectorAll('.note-row')[3]; row.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true })); return true; })()`,
    wait: 1000,
  },
  { name: 'Material tooltip previews the note', js: state, wait: 100, expect: (s) => !!s.tooltip && /edited/.test(s.tooltip) && s.tooltip.split('\n').length >= 3, shot: '11-tooltip' },
  {
    name: 'scroll to the bottom',
    js: `(() => { document.querySelectorAll('.note-row')[3].dispatchEvent(new MouseEvent('mouseleave', { bubbles: true })); const v = document.querySelector('.note-viewport'); v.scrollTop = v.scrollHeight; return true; })()`,
    wait: 800,
  },
  { name: 'still only a window of rows rendered', js: state, wait: 100, expect: (s) => s.viewportItems > 5 && s.viewportItems < 60 && s.cards.length > 0 },
  { name: 'switch to paper cards', js: click('mat-button-toggle[value=cards] button'), wait: 900 },
  { name: 'cards view, still virtualised', js: state, wait: 100, expect: (s) => s.view === 'cards' && s.viewportItems < 25, shot: '12-cards-large' },
  { name: 'back to automatic', js: click('mat-button-toggle[value=auto] button'), wait: 900 },
  { name: 'compact again', js: state, wait: 100, expect: (s) => s.view === 'compact' },

  { name: 'open Overview with 150+ notes', js: clickText('a.mat-mdc-list-item', 'Overview'), wait: 1800 },
  { name: 'Overview counts the bulk notes', js: dash, expect: (d) => d.total === SEED_NOTES + 1 + BULK && d.hero >= BULK + 1 && d.columns >= 10, shot: '12b-overview-large' },
  { name: 'Overview in dark theme', js: click('.app-header button:last-of-type'), wait: 2500, shot: '12c-overview-dark' },
  { name: 'light theme again', js: click('.app-header button:last-of-type'), wait: 2000 },
  { name: 'back to Notes', js: clickText('a.mat-mdc-list-item', 'Notes'), wait: 1500 },

  // ── Delete a note ─────────────────────────────────────
  { name: 'find the note', js: typeInto('.search-field input', 'Deploy checklist'), wait: 1000 },
  { name: 'open it', js: click('.note-row'), wait: 1500 },
  { name: 'delete for real', js: click('.sheet-foot button[color=warn]'), wait: 800 },
  { name: 'confirm delete', js: click('.wn-btn-confirm'), wait: 1200 },
  { name: 'deleted success dialog', js: stateReady, wait: 100, expect: (s) => /Note deleted/.test(s.dialog) && s.total === 0, shot: '13-deleted' },
  { name: 'OK', js: okReady, wait: 800 },
  { name: 'clear search', js: typeInto('.search-field input', ''), wait: 1000 },

  // ── Google Drive backup + restore (fake Google running the real Code.gs) ──
  { name: 'open Settings', js: clickText('a.mat-mdc-list-item', 'Settings'), wait: 1800 },
  {
    name: 'backup card: not set up, actions disabled, no header button',
    js: sync,
    expect: (s) => /Not set up/.test(s.status) && s.disabled.test && s.disabled.backup && s.disabled.restore && !s.headerBtn,
  },
  { name: 'enter URL + a wrong secret', js: `(${typeInto('[data-field=url]', SYNC_URL)}) && (${typeInto('[data-field=secret]', 'wrong-secret-key-000000')})`, expect: (r) => r === true },
  { name: 'turn encryption off (first backup is readable)', js: click('mat-slide-toggle[data-field=encrypt] button'), wait: 500 },
  { name: 'save', js: click('[data-action=save]'), wait: 1200 },
  { name: 'settings saved dialog', js: dlgReady, wait: 100, expect: (d) => /Backup settings saved/.test(d.title) && /Everything is set/.test(d.text) },
  { name: 'OK', js: okReady, wait: 500 },
  { name: 'header backup button appears once configured', js: sync, wait: 100, expect: (s) => s.headerBtn && !s.disabled.test },
  { name: 'test with the wrong secret', js: click('[data-action=test]'), wait: 2000 },
  { name: 'wrong secret is refused by the script', js: dlgReady, wait: 100, expect: (d) => /Connection failed/.test(d.title) && /secret key does not match/.test(d.text), shot: '20-sync-wrong-secret' },
  { name: 'OK', js: okReady, wait: 500 },
  {
    name: 'Generate makes a visible 30-char key',
    js: `(${click('[data-action=generate]')}, new Promise(r => setTimeout(() => { const i = ${q('[data-field=secret]')}; r({ len: i.value.length, type: i.type }); }, 300)))`,
    expect: (r) => r.len === 30 && r.type === 'text',
  },
  { name: 'use the key the fake script expects, save', js: `(${typeInto('[data-field=secret]', SYNC_SECRET)}) && (${click('[data-action=save]')})`, wait: 1200 },
  { name: 'OK', js: okReady, wait: 500 },
  {
    name: 'secret field is cleared after saving (write-only), hint says it is saved',
    js: `({ value: ${q('[data-field=secret]')}.value, hint: ${q('[data-hint=secret]')}?.textContent ?? '' })`,
    wait: 100,
    expect: (r) => r.value === '' && /Saved \(hidden\)/.test(r.hint),
  },
  { name: 'copy Apps Script code', js: click('[data-action=copy-script]'), wait: 1000 },
  { name: 'copied dialog', js: dlgReady, wait: 100, expect: (d) => /Apps Script code copied/.test(d.title) && /secret key filled in/.test(d.text) },
  {
    name: 'clipboard holds Code.gs with the saved secret',
    node: ({ clipboard }) => clipboard.readText(),
    expect: (t) => t.includes('function doPost(e)') && t.includes(`const SYNC_SECRET = '${SYNC_SECRET}';`),
  },
  { name: 'OK', js: okReady, wait: 500 },
  { name: 'test connection', js: click('[data-action=test]'), wait: 2000 },
  { name: 'connected', js: dlgReady, wait: 100, expect: (d) => /Connected/.test(d.title) && /WinNotes Backups/.test(d.text) },
  { name: 'OK', js: okReady, wait: 500 },
  { name: 'folder + sheet links shown', js: `document.querySelectorAll('.backup-card .links a').length`, wait: 100, expect: (n) => n === 2 },
  { name: 'back up now (unencrypted)', js: click('[data-action=backup]'), wait: 2500 },
  {
    name: 'backup complete',
    js: dlgReady,
    wait: 100,
    expect: (d) => /Backup complete/.test(d.title) && /notes and \d+ categories/.test(d.text) && !/encrypted/.test(d.text),
  },
  { name: 'OK', js: okReady, wait: 500 },
  {
    name: 'Drive has 1 readable backup; Sheet lists every note',
    node: ({ fake }) => {
      const files = fake.google.files();
      const snap = JSON.parse(files[0].data);
      return {
        files: files.length,
        format: snap.format,
        notes: snap.notes.length,
        sheetRows: fake.google.sheet('Notes').length - 1,
        log: fake.google.sheet('Backups').length - 1,
      };
    },
    expect: (r) => r.files === 1 && r.format === 'winnotes-backup' && r.notes > 100 && r.sheetRows === r.notes && r.log === 1,
  },
  { name: 'status shows the last backup', js: sync, wait: 100, expect: (s) => /Last backup/.test(s.status) && !/encrypted/.test(s.status) },

  // Encryption
  { name: 'turn encryption on', js: click('mat-slide-toggle[data-field=encrypt] button'), wait: 600 },
  {
    name: 'mismatched passphrases',
    js: `(${typeInto('[data-field=passphrase]', PASS)}) && (${typeInto('[data-field=passphrase2]', PASS + 'x')}) && (${click('[data-action=save]')})`,
    wait: 1200,
  },
  { name: 'mismatch is refused', js: dlgReady, wait: 100, expect: (d) => /Couldn't save/.test(d.title) && /different/.test(d.text) },
  { name: 'OK', js: okReady, wait: 500 },
  { name: 'matching passphrases, save', js: `(${typeInto('[data-field=passphrase2]', PASS)}) && (${click('[data-action=save]')})`, wait: 1200, shot: '21-sync-saved' },
  { name: 'OK', js: okReady, wait: 500 },
  { name: 'back up now (encrypted)', js: click('[data-action=backup]'), wait: 3000 },
  { name: 'encrypted backup complete', js: dlgReady, wait: 100, expect: (d) => /Backup complete/.test(d.title) && /\.enc\.json \(encrypted\)/.test(d.text) },
  { name: 'OK', js: okReady, wait: 500 },
  {
    name: 'Google only sees ciphertext; it decrypts with the passphrase',
    node: ({ fake, crypto }) => {
      const f = fake.google.files()[0];
      const plain = JSON.parse(crypto.decryptBackup(f.data, PASS));
      return {
        files: fake.google.files().length,
        name: f.name,
        leaks: f.data.includes('Docker cleanup commands'),
        enc: f.data.includes('"format":"winnotes-backup-enc"'),
        decrypted: plain.notes.some((n) => n.title === 'Docker cleanup commands'),
        sheet: String(fake.google.sheet('Notes')[1]?.[0] ?? ''),
      };
    },
    expect: (r) => r.files === 2 && /\.enc\.json$/.test(r.name) && !r.leaks && r.enc && r.decrypted && /encrypted/.test(r.sheet),
  },

  // Restore
  { name: 'change local data after the backup', js: `window.api.notes.create({ title: 'Added after backup' }).then(() => true)`, expect: (r) => r === true },
  { name: 'Restore…', js: click('[data-action=restore]'), wait: 2000 },
  {
    name: 'restore dialog lists both backups, newest selected',
    js: `${until(`!!document.querySelector('.backups mat-radio-button') && !document.querySelector('.wn-loading-overlay')`)}.then(() => ({ title: [...document.querySelectorAll('.mat-mdc-dialog-title')].pop()?.textContent.trim(), items: document.querySelectorAll('.backups mat-radio-button').length, firstChecked: !!document.querySelector('.backups mat-radio-button:first-child.mat-mdc-radio-checked'), lock: !!document.querySelector('.backups mat-radio-button:first-child .lock') }))`,
    wait: 100,
    expect: (r) => /Restore from Google Drive/.test(r.title) && r.items === 2 && r.firstChecked && r.lock,
    shot: '22-sync-restore-list',
  },
  { name: 'pick it', js: clickReady('.wn-btn-confirm'), wait: 900 },
  { name: 'danger confirmation', js: dlgReady, wait: 100, expect: (d) => /Replace all notes/.test(d.title) && /safety copy/.test(d.text), shot: '23-sync-restore-confirm' },
  { name: 'confirm restore', js: clickReady('.wn-btn-confirm'), wait: 3500 },
  { name: 'restored', js: dlgReady, wait: 100, expect: (d) => /Notes restored/.test(d.title) && /before-restore-/.test(d.text) },
  { name: 'OK', js: okReady, wait: 500 },
  {
    name: 'note added after the backup is gone; sidebar count matches the backup',
    js: `Promise.all([window.api.notes.list({ search: 'Added after backup' }), window.api.notes.list()]).then(([a, all]) => ({ added: a.length, total: all.length, sidebar: Number(document.querySelector('.cat-list .cat-count')?.textContent) }))`,
    expect: (r) => r.added === 0 && r.total > 100 && r.sidebar === r.total,
  },
  {
    name: 'safety copy of the old database exists',
    node: ({ OUT }) => safetyCopies(OUT),
    expect: (n) => n === 1,
  },

  // Wrong passphrase must not touch the data
  {
    name: 'save a wrong passphrase',
    js: `(${typeInto('[data-field=passphrase]', 'not the passphrase')}) && (${typeInto('[data-field=passphrase2]', 'not the passphrase')}) && (${click('[data-action=save]')})`,
    wait: 1200,
  },
  { name: 'OK', js: okReady, wait: 500 },
  { name: 'Restore… again', js: click('[data-action=restore]'), wait: 2000 },
  { name: 'pick the newest', js: clickReady('.wn-btn-confirm'), wait: 900 },
  { name: 'confirm', js: clickReady('.wn-btn-confirm'), wait: 3500 },
  { name: 'wrong passphrase is reported', js: dlgReady, wait: 100, expect: (d) => /Couldn't restore/.test(d.title) && /Wrong passphrase/.test(d.text), shot: '24-sync-wrong-passphrase' },
  { name: 'OK', js: okReady, wait: 500 },
  { name: 'nothing replaced: no second safety copy', node: ({ OUT }) => safetyCopies(OUT), expect: (n) => n === 1 },
  {
    name: 'correct passphrase again',
    js: `(${typeInto('[data-field=passphrase]', PASS)}) && (${typeInto('[data-field=passphrase2]', PASS)}) && (${click('[data-action=save]')})`,
    wait: 1200,
  },
  { name: 'OK', js: okReady, wait: 500 },
  { name: 'card screenshot', js: `(document.querySelector('app-google-backup-card').scrollIntoView(), true)`, wait: 600, shot: '25-sync-card' },
  { name: 'dark theme card', js: click('.app-header button:last-of-type'), wait: 1500, shot: '26-sync-card-dark' },
  { name: 'light theme', js: click('.app-header button:last-of-type'), wait: 1200 },
  { name: 'a change to be backed up on close', js: `window.api.notes.create({ title: 'Written before closing' }).then(() => true)`, expect: (r) => r === true },

  // ── Newest created note is always first ───────────────
  {
    name: 'editing + pinning the oldest note does not move it above newer ones',
    js: `(async () => {
      const before = await window.api.notes.list();
      await window.api.notes.update({ id: before[before.length - 1].id, pinned: true });
      const after = await window.api.notes.list();
      return {
        same: before.map(n => n.id).join() === after.map(n => n.id).join(),
        sorted: after.every((n, i) => i === 0 || after[i - 1].createdAt >= n.createdAt),
        first: after[0].title,
      };
    })()`,
    expect: (r) => r.same && r.sorted && r.first === 'Written before closing',
  },
  { name: 'open Notes', js: clickText('a.mat-mdc-list-item', 'Notes'), wait: 1500 },
  { name: 'search, so a new note would be hidden', js: typeInto('.search-field input', 'docker'), wait: 1000 },
  { name: 'new note while searching', js: click('.new-btn'), wait: 600 },
  { name: 'search is cleared, new note is first', js: stateReady, wait: 100, expect: (s) => /Note created/.test(s.dialog) && s.cards[0] === 'Untitled note' && s.total > 100, shot: '27-newest-first' },
  { name: 'OK', js: okReady, wait: 500 },
  { name: 'scroll to the bottom', js: `(() => { const v = ${q('.note-viewport')}; v.scrollTop = v.scrollHeight; return v.scrollTop > 0; })()`, wait: 600, expect: (r) => r === true },
  { name: 'new note while scrolled down', js: click('.new-btn'), wait: 600 },
  { name: 'dialog, then OK', js: okReady, wait: 600 },
  { name: 'list is back at the top', js: `${q('.note-viewport')}.scrollTop`, wait: 100, expect: (n) => n === 0 },

  // ── Close confirmation (+ automatic backup) ─────────────
  { name: 'window close asks first', main: 'close', wait: 1200 },
  { name: 'close confirmation dialog', js: stateReady, wait: 100, expect: (s) => /Close WinNotes/.test(s.dialog), shot: '14-close-confirm' },
  { name: 'No keeps the app open', js: click('.wn-btn-cancel'), wait: 800, expect: (r) => r === true },
  { name: 'close again', main: 'close', wait: 1200 },
  { name: 'Yes backs up, then closes the app', js: clickReady('.wn-btn-confirm'), wait: 8000 },

  // Checked after the window closed (run.js)
  {
    name: 'closing uploaded an encrypted backup with the last change',
    afterClose: true,
    node: ({ fake, crypto }) => {
      const files = fake.google.files();
      const plain = JSON.parse(crypto.decryptBackup(files[0].data, PASS));
      return { files: files.length, last: plain.notes.some((n) => n.title === 'Written before closing') };
    },
    expect: (r) => r.files === 3 && r.last,
  },
];
