# IPC contract

All renderer ↔ main communication uses `ipcRenderer.invoke` / `ipcMain.handle` (request/response, Promise-based).
The single source of truth is `shared/contracts.ts`.

## Current channels
| Channel | `window.api` method | Args | Returns |
|---|---|---|---|
| `app:info` | `app.info()` | none | `AppInfo` (versions, DB path) |
| `notes:list` | `notes.list(search?)` | `string?` | `Note[]` (pinned first, newest first) |
| `notes:get` | `notes.get(id)` | `number` | `Note \| null` |
| `notes:create` | `notes.create(input)` | `NoteCreate` | `Note` (throws if title empty) |
| `notes:update` | `notes.update(input)` | `NoteUpdate` (partial + id) | `Note` |
| `notes:delete` | `notes.delete(id)` | `number` | `boolean` |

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
`Error invoking remote method 'x': Error: <message>`. Catch it in the store or component and show a `MatSnackBar`.

## Main → renderer events (not used yet)
If needed (e.g. menu actions, file-watch): `webContents.send('evt:name', data)` in main, plus an
`on(channel, cb)` wrapper in the preload that returns an unsubscribe function. Add the event names to the contract.
