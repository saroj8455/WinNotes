/**
 * E2E steps. Each step: { name, js?, main?: 'close', wait?, expect?(result), shot? }
 * `js` runs in the renderer; `state` returns a snapshot of the UI used by expectations.
 */
const q = (sel) => `document.querySelector(${JSON.stringify(sel)})`;
const click = (sel) => `(${q(sel)} ? (${q(sel)}.click(), true) : false)`;
const state = `({
  cards: [...document.querySelectorAll('.note-card .card-title')].map(e => e.textContent.trim()),
  overlay: !!document.querySelector('.wn-loading-overlay'),
  inert: !!document.querySelector('app-root > div')?.hasAttribute('inert'),
  dialog: [...document.querySelectorAll('.mat-mdc-dialog-title')].map(e => e.textContent.trim()).pop() || null,
  focused: String(document.activeElement?.className ?? ''),
  unsaved: !!document.querySelector('.unsaved'),
  editor: !!window.tinymce?.activeEditor,
  tokens: window.tinymce?.activeEditor?.getBody().querySelectorAll('.token').length ?? 0,
  styled: getComputedStyle(document.body).fontFamily.startsWith('Inter'),
})`;
const typeInto = (sel, value) =>
  `(() => { const el = ${q(sel)}; el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`;

module.exports = [
  { name: 'global styles applied (CSP allows stylesheet)', js: state, expect: (s) => s.styled && s.cards.length === 0, shot: '01-empty' },

  { name: 'new note shows blocking loader', js: click('.new-btn'), wait: 150 },
  { name: 'loader overlay visible + page inert', js: state, wait: 900, expect: (s) => s.overlay && s.inert, shot: '02-loader' },
  { name: 'success dialog after create, OK focused', js: state, wait: 100, expect: (s) => /Note created/.test(s.dialog) && s.focused.includes('wn-btn-ok'), shot: '03-created' },
  { name: 'close dialog with OK', js: click('.wn-btn-ok'), wait: 2500, expect: (r) => r === true },
  { name: 'fresh note is not marked unsaved', js: state, wait: 100, expect: (s) => s.editor && !s.unsaved },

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
  { name: 'code blocks are syntax highlighted', js: state, wait: 100, expect: (s) => s.tokens > 5 && s.unsaved, shot: '04-edited' },

  { name: 'save', js: click('button[type=submit]'), wait: 1200 },
  { name: 'success dialog after save', js: state, wait: 100, expect: (s) => /Saved/.test(s.dialog) && s.cards[0] === 'Deploy checklist', shot: '05-saved' },
  { name: 'OK', js: click('.wn-btn-ok'), wait: 1500 },
  { name: 'saved note is clean', js: state, wait: 100, expect: (s) => !s.unsaved },

  { name: 'delete asks for confirmation, Cancel focused', js: click('.sheet-foot button[color=warn]'), wait: 800 },
  { name: 'delete confirm dialog', js: state, wait: 100, expect: (s) => /Delete note/.test(s.dialog) && s.focused.includes('wn-btn-cancel'), shot: '06-delete-confirm' },
  { name: 'cancel keeps the note', js: click('.wn-btn-cancel'), wait: 800 },
  { name: 'note still there', js: state, wait: 100, expect: (s) => s.cards.length === 1 },

  { name: 'search matches text inside code', js: typeInto('input[type=search]', 'rsync'), wait: 1000 },
  { name: 'search result', js: state, wait: 100, expect: (s) => s.cards.length === 1 },
  { name: 'search miss', js: typeInto('input[type=search]', 'zzz-no-match'), wait: 1000 },
  { name: 'no results', js: state, wait: 100, expect: (s) => s.cards.length === 0 },
  { name: 'clear search', js: typeInto('input[type=search]', ''), wait: 1000 },

  { name: 'dark theme', js: click('.app-header button:last-of-type'), wait: 3000, shot: '07-dark' },
  { name: 'dark class applied', js: `document.body.classList.contains('dark-theme')`, wait: 100, expect: (r) => r === true },
  { name: 'back to light', js: click('.app-header button:last-of-type'), wait: 2500 },

  { name: 'delete for real', js: click('.sheet-foot button[color=warn]'), wait: 800 },
  { name: 'confirm delete', js: click('.wn-btn-confirm'), wait: 1200 },
  { name: 'deleted success dialog', js: state, wait: 100, expect: (s) => /Note deleted/.test(s.dialog) && s.cards.length === 0, shot: '08-deleted' },
  { name: 'OK', js: click('.wn-btn-ok'), wait: 800 },

  { name: 'window close asks first', main: 'close', wait: 1200 },
  { name: 'close confirmation dialog', js: state, wait: 100, expect: (s) => /Close WinNotes/.test(s.dialog), shot: '09-close-confirm' },
  { name: 'No keeps the app open', js: click('.wn-btn-cancel'), wait: 800, expect: (r) => r === true },
  { name: 'close again', main: 'close', wait: 1200 },
  { name: 'Yes closes the app', js: click('.wn-btn-confirm'), wait: 1500 },
];
