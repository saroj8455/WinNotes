# Testing

| Kind | Command | What it covers |
|---|---|---|
| Typecheck | `npm run typecheck` | Renderer + main process TypeScript |
| Unit | `npm test` (or `npx ng test --watch=false --browsers=ChromeHeadless`) | Angular services/utils (Karma + Jasmine) |
| End-to-end | `npm run e2e` (build + run) / `npm run e2e:only` (already built) | Real Electron app, real SQLite, real TinyMCE |

## End-to-end smoke test (`tools/e2e/`)
- `run.js` starts the **built** app in Electron with an **isolated profile** (`%TEMP%\winnotes-e2e`). Your real
  notes in `%APPDATA%\WinNotes` are never touched.
- `steps.js` drives the UI by running JS in the renderer, checks each step, and saves screenshots to
  `%TEMP%\winnotes-e2e\shots\`.
- Exit code 0 = pass. Any renderer `console.error` (e.g. a CSP violation) also fails the run, except errors a
step provokes on purpose (listed in `EXPECTED_ERRORS` in `run.js`).

The isolated DB starts with the **seed** (22 notes, 9 categories); steps assume that.

Covered flows: Overview date range (presets, Material calendar range, custom state) · Overview landing page (KPIs, 30 day slots, ranked bars, column tooltip, table view, bar → filtered notes, 150+ notes, dark theme) · seed present · category filter · sidebar category search + "Create" offer · category picker
(pick, inline create) · new category via prompt · duplicate name refused · delete category (notes kept) ·
search by category name · 130 bulk notes → auto compact view, virtual scroll, Material tooltip, view toggle ·
window reload keeps `index.html#/notes` ·
global styles load under the CSP · blocking loader + `inert` · success dialogs (OK focused) ·
fresh/saved notes are not "unsaved" · Prism highlighting · delete confirmation (Cancel focused) · search in
note text · dark theme · delete · **Google Drive backup** (setup card, wrong secret refused, Generate, Copy Apps Script
code → clipboard, Test connection, plain + encrypted backup, Google sees only ciphertext, Restore list → confirm →
data replaced + safety copy, wrong passphrase changes nothing) · close-app confirmation (No keeps it open, Yes backs
up then closes; checked after the window is gone).

**Add a step:** `{ name, js: '<renderer JS>', wait: ms, expect: (result) => boolean, shot: 'file-name' }`.
Use `main: 'close'` to trigger the window's close button from the main process. `node: (ctx) => …` runs in the
test process instead (ctx: `fake` Google, `OUT`, `clipboard`, the app's `crypto` module); `afterClose: true` runs
it after the window closed.

**Fake Google** (`fake-apps-script.js`): runs the real `google-apps-script/Code.gs` in a Node `vm` with in-memory
DriveApp/SpreadsheetApp/PropertiesService/LockService/ContentService, behind a local HTTP server that answers
`POST …/exec` with a 302 to a GET URL, like Google. If `Code.gs` starts using another Apps Script API, add it there.

> Timing: anything behind the loader should **wait for its result**, not sleep: use `okReady`, `clickReady(sel)`,
> `dlgReady`, `stateReady` or `until(cond)` from `steps.js` (they poll until the dialog/element is there and the loader
> is gone). Plain `wait:` sleeps are fine for instant UI. Running `npm start` at the same time slows everything down.
> A failed screenshot (Chromium "UnknownVizError" under GPU load) is logged as `WARN`, not counted as a failure.

> Run e2e after any change to CSP, `angular.json` build options, TinyMCE/Prism, dialogs, or `electron/main.ts`.
> Dev mode (`npm start`) does not catch production-only issues like CSS inlining.

## Contrast check snippet
```bash
node -e "const L=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4);return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]};const [a,b]=process.argv.slice(1);const x=L(a),y=L(b);console.log(((Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)).toFixed(2))" "#5e5d59" "#fffdf8"
```
