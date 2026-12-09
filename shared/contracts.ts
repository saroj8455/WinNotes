/**
 * Shared contract between Electron (main + preload) and Angular (renderer).
 *
 * RULES
 * - TYPES ONLY. No runtime values (no consts, enums, functions).
 *   The sandboxed preload cannot `require()` local files, so anything here
 *   must be erased at compile time. Use string-literal unions instead of enums.
 * - Every new IPC call: add it to `IpcChannel`, `WinNotesApi`, the preload,
 *   and a handler in `electron/ipc/`. See docs/ipc.md.
 */

export interface Note {
  id: number;
  title: string;
  content: string;
  pinned: boolean;
  createdAt: string; // ISO-8601 (UTC)
  updatedAt: string; // ISO-8601 (UTC)
}

export interface NoteCreate {
  title: string;
  content?: string;
  pinned?: boolean;
}

export interface NoteUpdate {
  id: number;
  title?: string;
  content?: string;
  pinned?: boolean;
}

export interface AppInfo {
  name: string;
  version: string;
  electron: string;
  node: string;
  chrome: string;
  dbPath: string;
}

/** Every IPC channel name. Keep in sync with preload + handlers. */
export type IpcChannel =
  | 'app:info'
  | 'notes:list'
  | 'notes:get'
  | 'notes:create'
  | 'notes:update'
  | 'notes:delete';

/** The API exposed on `window.api` by electron/preload.ts. */
export interface WinNotesApi {
  app: {
    info(): Promise<AppInfo>;
  };
  notes: {
    list(search?: string): Promise<Note[]>;
    get(id: number): Promise<Note | null>;
    create(input: NoteCreate): Promise<Note>;
    update(input: NoteUpdate): Promise<Note>;
    delete(id: number): Promise<boolean>;
  };
}
