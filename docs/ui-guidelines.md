# UI guidelines

## Who does what
| Need | Use |
|---|---|
| Buttons, inputs, lists, dialogs, menus, snackbars, cards, toolbar, sidenav | **Angular Material** |
| Grid (`container-fluid`, `row`, `col-*`) | **Bootstrap grid** |
| Spacing, flex, display, text, sizing, overflow (`p-3`, `d-flex`, `gap-2`, `flex-grow-1`, `text-center`) | **Bootstrap utilities** |
| Colors / typography | Material theme (`styles.scss`) |

Only `bootstrap-grid.min.css` and `bootstrap-utilities.min.css` are loaded (see `angular.json` → `styles`).
No Bootstrap components, reboot, or JS, so Material styles are never overridden.

## Theme
- Defined in `src/styles.scss` using the Material 17 (M2) API: `define-palette`, `define-light-theme`, `define-dark-theme`.
- Primary indigo, accent amber, warn red.
- Dark mode: `ThemeService.toggle()` adds `.dark-theme` to `<body>`, saved in `localStorage`.
- Fonts (Roboto) and Material Icons come from npm, so they work offline.

## Routing
- Hash routing (`#/notes`), required for `file://`.
- `ShellComponent` wraps all pages; features are lazy-loaded with `loadComponent`.
- Add a nav entry in `ShellComponent.navItems`.

## Recipe: new feature page
1. `src/app/features/<name>/<name>-page.component.ts`: standalone component; import only the Material modules it uses.
2. Add a route child in `app.routes.ts`:
   ```ts
   { path: 'tasks', title: 'Tasks · WinNotes',
     loadComponent: () => import('./features/tasks/tasks-page.component').then(m => m.TasksPageComponent) },
   ```
3. Add `{ path: '/tasks', label: 'Tasks', icon: 'checklist' }` to `navItems` in the shell.
4. State: create `core/services/<name>.store.ts` (signals) and add data access via IPC ([ipc.md](ipc.md)).

## Conventions
- Standalone components, `inject()`, signals, `@if` / `@for` / `@empty`.
- Reactive forms (`FormBuilder.nonNullable`).
- Keep component SCSS tiny (budget warns at 4 kB); prefer utility classes.
- Icons: Material Icons ligatures, e.g. `<mat-icon>delete</mat-icon>` (https://fonts.google.com/icons).
- User feedback: `MatSnackBar` for success/errors. Confirmations currently use `confirm()`; replace with `MatDialog` as the app grows.
