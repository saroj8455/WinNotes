import { app, BrowserWindow, shell } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { IpcEvent } from '../shared/contracts';
import { closeDatabase, openDatabase } from './db/database';
import { registerIpcHandlers } from './ipc';

const isDev = process.env['ELECTRON_DEV'] === '1';
const DEV_URL = 'http://localhost:4200';

let mainWindow: BrowserWindow | null = null;

/**
 * Close confirmation (see docs/architecture.md → "Close confirmation"):
 * 'close' is cancelled and the renderer is asked to show a Material dialog.
 * When the user clicks "Yes", the renderer calls app:confirm-close, which sets
 * this flag and closes the window for real.
 */
let allowClose = false;

function createWindow(): void {
  allowClose = false;
  // dist-electron/electron -> project root (dev) or app.asar root (packaged)
  const iconPath = path.join(__dirname, '..', '..', 'build', 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 560,
    title: 'WinNotes',
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#F0EEE6', // paper "desk" colour: avoids a white flash on start
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      // Compiled location: dist-electron/electron/preload.js
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const win = mainWindow;
  win.once('ready-to-show', () => win.show());

  // Open external links in the default browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) void shell.openExternal(url);
    return { action: 'deny' };
  });

  win.on('close', (event) => {
    const wc = win.webContents;
    // Never trap the user: close directly if the page can't show the dialog.
    if (allowClose || wc.isCrashed() || wc.isLoading()) return;
    event.preventDefault();
    wc.send('app:close-requested' satisfies IpcEvent);
  });
  // Renderer frozen, or Windows is logging off / shutting down: don't block.
  win.on('unresponsive', () => (allowClose = true));
  win.on('query-session-end', () => (allowClose = true));
  win.on('session-end', () => (allowClose = true));

  if (isDev) {
    void win.loadURL(DEV_URL);
    win.webContents.openDevTools({ mode: 'detach' });
  } else {
    // dist-electron/electron/main.js -> ../../dist/win-notes/browser/index.html
    void win.loadFile(path.join(__dirname, '..', '..', 'dist', 'win-notes', 'browser', 'index.html'));
  }

  win.on('closed', () => (mainWindow = null));
}

// Only one running instance (important: SQLite file is shared).
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    openDatabase();
    registerIpcHandlers({
      confirmClose: () => {
        allowClose = true;
        mainWindow?.close();
      },
    });
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => closeDatabase());
