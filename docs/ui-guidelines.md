# UI guidelines

Read [branding.md](branding.md) for colours, fonts, and accessibility rules.

## Who does what
| Need | Use |
|---|---|
| Buttons, inputs, dialogs, menus, cards, sidenav, spinner | **Angular Material** |
| Grid (`container-fluid`, `row`, `col-*`) | **Bootstrap grid** |
| Spacing, flex, display, text, overflow (`p-3`, `d-flex`, `gap-2`, `flex-grow-1`, `text-center`) | **Bootstrap utilities** |
| Colours, fonts, shadows | **Brand tokens** (`var(--wn-*)` in `src/styles/_tokens.scss`) |
| Paper look | `.wn-paper`, `.wn-ruled`, `.wn-hand`, `<app-paperclip>` (`src/styles/_paper.scss`) |
| Rich text | TinyMCE ([editor.md](editor.md)) |

Only `bootstrap-grid.min.css` and `bootstrap-utilities.min.css` are loaded. There is no Bootstrap reboot, components, or JS.
Note that `list-unstyled` is **not** included; it belongs to Bootstrap's "content" CSS.

## Messages, confirmations, loading (required patterns)
| Situation | Do this | Never |
|---|---|---|
| User action that talks to the DB | `ui.run(() => store.x(), { busy: 'Saving note…', success: {...}, errorTitle: "Couldn't save the note" })` | Call the store directly from a button without the loader |
| Success / error message | `DialogService.success/error(title, message)`: Material dialog with **OK** | Snackbars, `alert()` |
| Destructive or irreversible action | `DialogService.confirm({ ..., danger: true })` (focus starts on Cancel) | `confirm()` |
| Background refresh (search) | Inline `mat-progress-bar`; no blocking overlay | Blocking loader per keystroke |

Message style: short title ("Note deleted"), one sentence of message, and put the note title in quotes.
Error titles use the form "Couldn't …". Button labels are verbs ("Delete", "Discard", "Keep editing").

## Theme
- Light + dark via `ThemeService.dark` (adds `.dark-theme` to `<body>`). Tokens switch automatically.
- Handwritten note text via `ThemeService.handwriting` (adds `.handwriting`).
- Both are stored in `localStorage` (UI preference, not data).

## Routing
- Hash routing (`#/notes`), required for `file://`.
- `ShellComponent` wraps all pages; features are lazy-loaded with `loadComponent`.
- The notes route has a `canDeactivate` guard that asks before leaving with unsaved edits.

## Recipe: new feature page
1. `src/app/features/<name>/<name>-page.component.ts`: standalone; import only the Material modules it uses.
2. Add a child route in `app.routes.ts`, and add `{ path, label, icon }` to `navItems` in the shell.
3. State: `core/services/<name>.store.ts` (signals) plus data access via IPC ([ipc.md](ipc.md)).
4. Wrap user actions in `UiActionService.run`.
5. Page title: `<h1 class="wn-hand">` (set `font-family` in the component; `.mat-typography h1` otherwise wins).
6. Add e2e steps for the main flow ([testing.md](testing.md)).

## Conventions
- Standalone components, `inject()`, signals, `@if` / `@for` / `@empty`, reactive forms.
- Clickable cards and list rows are real `<button>`s, with `aria-current` for the selected item.
- Icon-only buttons always have `aria-label` and a `matTooltip`.
- Keep component SCSS small (budget: warn 6 kB, error 10 kB). Shared looks go in `src/styles/_paper.scss`.
- Icons: Material Icons ligatures (`<mat-icon>delete</mat-icon>`), bundled offline.

## Categories
- Sidebar (shell): All notes · Uncategorized · each category with count and a ⋮ menu (Rename, Delete).
  "Find category" filters the list; if nothing matches exactly, it offers **Create "…"** (Enter also creates).
- Editor sheet: the tag-shaped **category picker** (mat-autocomplete). Type to search; "No category" clears it;
  **Create "…"** adds a category and assigns it. The change is saved with the note (Save / Ctrl+S).
- Colours come from `src/styles/_categories.scss` (`.cat-<color>` sets `--cat-bg` / `--cat-fg`). Use `.wn-cat-chip`
  and `.wn-cat-dot`. Never hard-code a category colour.

## Large lists (100+ notes)
- The notes list is a `cdk-virtual-scroll-viewport`. **Row heights are fixed** (`CARD_ROW_PX` 156, `COMPACT_ROW_PX` 44):
  change the constant and the SCSS together, or scrolling will jump.
- Views: Automatic (compact above 100 notes) / Paper cards / Compact. Compact rows show a multi-line
  `matTooltip` with `matTooltipClass="wn-note-tooltip"` (keeps line breaks).
- Don't use `:nth-child` styling inside the viewport (DOM nodes are recycled); use the index from `*cdkVirtualFor`.

## Overview dashboard & charts
- Route `/overview` is the landing page. It loads `notes:stats` once per visit (blocking loader) and has a Refresh button.
- **Date range filter** (one row, above all panels, scopes all of them): presets first, then the Material
  `mat-date-range-picker`. Calendar picks apply when the calendar closes; typed dates on change. Range changes refresh
  inline (`.panels.stale` dims the previous render + thin progress bar) so nothing jumps.
- Chart components: `shared/components/charts/` (`ColumnChartComponent`, helpers in `chart-utils.ts`).
  Ranked bars are plain HTML in the dashboard template.
- Rules (from the dataviz method):
  - Pick the form first: a single number is a **stat tile**, not a chart. Exactly **one hero figure** per view (Inter, ≥ 48px).
  - One series = one hue (`--wn-chart-mark`), **no legend**; the title says what is plotted.
  - Bars/columns ≤ 24px thick, 4px rounded data end, square at the baseline; hairline, solid, recessive gridlines.
  - Label selectively (max column, bar ends), never every point. Text uses ink tokens, never the mark colour.
  - Every chart has a hover tooltip (value first) **and** a "Show table" view, so no value depends on hovering.
  - Never a dual axis. Never a pie/donut: use ranked bars.
  - New chart colours: run the dataviz validator against `--wn-paper` in light **and** dark and add tokens.
