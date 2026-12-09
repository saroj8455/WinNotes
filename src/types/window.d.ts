import type { WinNotesApi } from '../../shared/contracts';

declare global {
  interface Window {
    /** Present only when running inside Electron (exposed by electron/preload.ts). */
    api?: WinNotesApi;
  }
}

export {};
