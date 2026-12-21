# IPC contract

All renderer ↔ main communication uses `ipcRenderer.invoke` / `ipcMain.handle` (request/response, Promise-based).
The single source of truth is `shared/contracts.ts`.

## Current channels
| Channel | `window.api` method | Args | Returns |
|---|---|---|---|
| `app:info` | `app.info()` | none | `AppInfo` (versions, DB path) |
| `app:confirm-close` | `app.confirmClose()` | none | `void`; the main process closes the window |
| `notes:list` | `notes.list(query?)` | `NoteQuery {search?, categoryId?}` (`categoryId` undefined = all, `null` = uncategorized) | `NoteSummary[]` (no HTML; newest **created** first, pins and edits don't change the order; search = title + text + category name) |
| `notes:get` | `notes.get(id)` | `number` | `Note \| null` |
| `notes:create` | `notes.create(input)` | `NoteCreate` | `Note` (throws if title is empty or longer than 200) |
| `notes:update` | `notes.update(input)` | `NoteUpdate` (partial + id) | `Note` |
| `notes:delete` | `notes.delete(id)` | `number` | `boolean` |
| `notes:stats` | `notes.stats(query)` | `StatsQuery {from, to}` (YYYY-MM-DD local, inclusive; validated) | `NoteStats` for that period: created (+ previous period), edited, words, with code, categories used, zero-filled day/week/month buckets, notes by category, 5 recently edited, total notes, oldest note day |
| `categories:list` | `categories.list()` | none | `CategoryOverview {categories (with noteCount), total, uncategorized}` |
| `categories:create` | `categories.create(input)` | `CategoryCreate {name, color?}` | `Category` (throws on duplicate name, case-insensitive) |
| `categories:update` | `categories.update(input)` | `CategoryUpdate {id, name?, color?}` | `Category` |
| `categories:delete` | `categories.delete(id)` | `number` | `boolean` (notes become uncategorized) |
| `sync:get-settings` | `sync.getSettings()` | none | `SyncSettings` (url, flags, keep, `configured`, `lastBackup`; secrets only as `hasSecret`/`hasPassphrase`) |
| `sync:save-settings` | `sync.saveSettings(update)` | `SyncSettingsUpdate` (omitted = keep; `''` clears a secret) | `SyncSettings` (throws on bad URL, short key/passphrase) |
| `sync:copy-script` | `sync.copyScript()` | none | `{secretIncluded}`; `Code.gs` with the saved secret is on the clipboard |
| `sync:test` | `sync.test()` | none | `SyncTestResult {folderUrl, sheetUrl, backups}` |
| `sync:backup` | `sync.backup(options?)` | `{onlyIfChanged?}` | `BackupResult` (`skipped: true` when unchanged) |
| `sync:list` | `sync.list()` | none | `RemoteBackup[]`, newest first |
| `sync:restore` | `sync.restore(fileId?)` | backup id (newest when omitted) | `RestoreResult` (counts + local safety copy path). Replaces ALL notes + categories |

`Note.content` is HTML (TinyMCE). `Note.excerpt` is a ≤160-character plain-text preview made in the main process.
Handlers validate ids (positive integers), titles, category names (1–40 chars) and category references.
`notes:create`/`notes:update` accept `categoryId` (`null` clears it; omitted on update = unchanged).
`sync:*` calls go to the internet from the main process; see [google-sync.md](google-sync.md).

## Events (main → renderer)
| Event | Subscribe | Meaning |
|---|---|---|
| `app:close-requested` | `app.onCloseRequested(cb)` returns an unsubscribe fn | The user tried to close the window; show the confirmation dialog |

Event names live in `IpcEvent` in `shared/contracts.ts`. The preload wraps `ipcRenderer.on` and never exposes it.
Callbacks arrive **outside Angular's zone**, so wrap the handler in `NgZone.run()`.

Naming: `<domain>:<action>`, lowercase.

## Recipe: add a new call (example `notes:duplicate`)
1. **`shared/contracts.ts`**: add `'notes:duplicate'` to `IpcChannel` and `duplicate(id: number): Promise<Note>` to `WinNotesApi.notes`.
2. **`electron/db/notes.repository.ts`**: implement the SQL.
3. **`electron/ipc/index.ts`**: `handle('notes:duplicate', (_e, id: number) => NotesRepository.duplicate(id));` and validate the input.
4. **`electron/preload.ts`**: `duplicate: (id) => invoke('notes:duplicate', id),`
5. **`src/app/core/services/electron-api.service.ts`**: add the same method to the browser mock.
6. Use it from a store (`NotesStore`), not from components directly.
7. Update the table above.

TypeScript enforces steps 1, 3, and 4 (the preload object must satisfy `WinNotesApi`; `handle()` only accepts known channels).

## Errors
An error thrown in a handler rejects the renderer Promise. The message arrives as
`Error invoking remote method 'x': Error: <message>`. `UiActionService` catches it, strips the prefix (`toUserMessage`), and shows an error dialog.

## Adding another main → renderer event
Add the name to `IpcEvent`, send it with `webContents.send(name satisfies IpcEvent)`, and expose a
`onX(cb)` method in the preload using the existing `on()` helper.
