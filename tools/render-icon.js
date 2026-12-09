/**
 * Renders src/assets/brand/logo.svg -> build/icon.png (512x512) with Electron's offscreen capture.
 *   npm run icon
 * electron-builder turns build/icon.png into the Windows exe/installer icon.
 */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const SVG = path.join(ROOT, 'src', 'assets', 'brand', 'logo.svg');
const OUT = path.join(ROOT, 'build', 'icon.png');
const SIZE = 512;

app.whenReady().then(async () => {
  const svg = fs.readFileSync(SVG, 'utf8').replace('<svg ', `<svg width="${SIZE}" height="${SIZE}" `);
  const win = new BrowserWindow({
    width: SIZE,
    height: SIZE,
    show: false,
    frame: false,
    transparent: true,
    webPreferences: { offscreen: true },
  });
  const html = `<html><body style="margin:0;background:transparent;overflow:hidden">${svg}</body></html>`;
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  await new Promise((r) => setTimeout(r, 400));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: SIZE, height: SIZE });
  fs.writeFileSync(OUT, img.resize({ width: SIZE, height: SIZE }).toPNG());
  console.log(`wrote ${path.relative(ROOT, OUT)} (${SIZE}x${SIZE})`);
  app.exit(0);
});
