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
  /** Rich text (HTML produced by the TinyMCE editor). */
  content: string;
  /** Plain-text preview (first ~160 chars of the content, tags stripped). */
  excerpt: string;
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

/** Request/response channels (renderer -> main, ipcRenderer.invoke). */
export type IpcChannel =
  | 'app:info'
  | 'app:confirm-close'
  | 'notes:list'
  | 'notes:get'
  | 'notes:create'
  | 'notes:update'
  | 'notes:delete';

/** Event channels (main -> renderer, webContents.send). */
export type IpcEvent = 'app:close-requested';

/** The API exposed on `window.api` by electron/preload.ts. */
export interface WinNotesApi {
  app: {
    info(): Promise<AppInfo>;
    /** User confirmed the close dialog: main process closes the window. */
    confirmClose(): Promise<void>;
    /** Main process asks the renderer to confirm closing. Returns an unsubscribe fn. */
    onCloseRequested(callback: () => void): () => void;
  };
  notes: {
    list(search?: string): Promise<Note[]>;
    get(id: number): Promise<Note | null>;
    create(input: NoteCreate): Promise<Note>;
    update(input: NoteUpdate): Promise<Note>;
    delete(id: number): Promise<boolean>;
  };
}
