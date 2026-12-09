# Rich-text editor (TinyMCE, self-hosted) & code highlighting

## What
- **TinyMCE 8**, self-hosted from `node_modules`, with no cloud and no API key. It is used through `@tinymce/tinymce-angular` 9.
- **License: GPL v2 or later**, selected with `license_key: 'gpl'`. See ADR-008 in [decisions.md](decisions.md).
- Code blocks: TinyMCE's `codesample` plugin, highlighted with **Prism** (`prismjs`, MIT) using the *Tomorrow* theme.

## How it is wired
| Piece | Where |
|---|---|
| TinyMCE files copied to `/tinymce` at build | `angular.json` → `assets` (glob from `node_modules/tinymce`) |
| Script URL (relative, works with `file://`) | `app.config.ts` → `TINYMCE_SCRIPT_SRC = 'tinymce/tinymce.min.js'` |
| Editor options | `src/app/features/notes/editor-config.ts` (`buildEditorInit`) |
| Prism core + languages (global `window.Prism`) | `angular.json` → `scripts` |
| Prism theme inside the editor | `assets/vendor/prism-tomorrow.min.css` (copied from `prismjs/themes`) |
| Lined-paper content styles | `src/assets/editor/paper-content.css` |
| Fonts inside the editor iframe | `assets/fonts/{inter,patrick-hand,jetbrains-mono}` (copied from `@fontsource`) |
| Toolbar look | `src/styles/_tinymce.scss` |

The editable area is an **iframe**, so global app CSS doesn't reach it. Its colours come from CSS variables
injected through `content_style`, using values from `LIGHT`/`DARK` in `editor-config.ts`, which mirror `_tokens.scss`.
When the theme or handwriting setting changes, the editor is **re-created** (`@for (key of [editorKey()])`),
because skin and content CSS only take effect at init.

## Toolbar
Undo/redo · block format (Paragraph, H1–H3, Preformatted) · bold/italic/underline/strike · text colour ·
bullet/numbered lists · quote · **code sample** · link · table · find & replace · clear formatting.
`toolbar_mode: 'wrap'` keeps all buttons visible.

## Code highlighting
Insert a code block with the `{;}` button, choose a language, and paste the code. Supported languages
(`CODE_LANGUAGES`): TypeScript, JavaScript, HTML/XML, CSS, SCSS, JSON, Bash, PowerShell, SQL, Python, Java, C#,
C, C++, Go, Rust, YAML, Markdown.

**Add a language:**
1. Add `node_modules/prismjs/components/prism-<lang>.min.js` to `angular.json` → `scripts`. Dependencies go first: `c` before `cpp`, `markup-templating` before `php`.
2. Add `{ text, value }` to `CODE_LANGUAGES`.

## Data
- Notes are stored as **HTML** in `notes.content`. A plain-text copy (`content_text`) is kept for search and
  list previews (DB v2). See [database.md](database.md).
- Old plain-text notes (v1) open fine: TinyMCE wraps them in `<p>`.

## Gotchas
- **False "unsaved changes" on open.** TinyMCE normalises the initial HTML, and tinymce-angular reports that as a change.
  `NotesPageComponent.onEditorReady()` resets the content control to pristine if there's no undo level yet.
  Keep this in mind if you add auto-save.
- Ctrl+S inside the editor needs `editor.addShortcut('meta+s', …)`: key presses in the iframe don't reach the document.
- The CSP needs `img-src blob:` for pasted images.
- Upgrading TinyMCE: check `license.md` still offers GPL, and re-run `npm run e2e`.
