import { app, BrowserWindow, shell } from 'electron';
import * as path from 'node:path';
import { closeDatabase, openDatabase } from './db/database';
import { registerIpcHandlers } from './ipc';

const isDev = process.env['ELECTRON_DEV'] === '1';
const DEV_URL = 'http://localhost:4200';

let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 500,
    title: 'WinNotes',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      // Compiled location: dist-electron/electron/preload.js
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow?.show());

  // Open external links in the default browser, never inside the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) void shell.openExternal(url);
    return { action: 'deny' };
  });

  if (isDev) {
    void mainWindow.loadURL(DEV_URL);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    // dist-electron/electron/main.js -> ../../dist/win-notes/browser/index.html
    void mainWindow.loadFile(
      path.join(__dirname, '..', '..', 'dist', 'win-notes', 'browser', 'index.html'),
    );
  }

  mainWindow.on('closed', () => (mainWindow = null));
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
    registerIpcHandlers();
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
