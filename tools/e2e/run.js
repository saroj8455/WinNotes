/**
 * WinNotes end-to-end smoke test (real Electron + built app, no extra dependencies).
 *
 *   npm run e2e            -> builds, then runs this file with Electron
 *
 * - Uses an ISOLATED profile in %TEMP%\winnotes-e2e (your real notes are never touched).
 * - Drives the renderer with executeJavaScript, checks expectations, saves screenshots.
 * - Exit code 0 = all checks passed, 1 = something failed. See docs/testing.md.
 */
const { app } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const OUT = process.env.WINNOTES_E2E_OUT || path.join(os.tmpdir(), 'winnotes-e2e');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
app.setPath('userData', path.join(OUT, 'userdata'));

const { startFakeAppsScript } = require('./fake-apps-script');
const fakeReady = startFakeAppsScript().then((fake) => {
  process.env.WINNOTES_E2E_SYNC_URL = fake.url;
  process.env.WINNOTES_E2E_SYNC_SECRET = fake.secret;
  return fake;
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
const consoleErrors = [];
// Errors a step provokes on purpose (Electron logs rejected IPC calls to the console).
const EXPECTED_ERRORS = [
  /A category named "docker" already exists/,
  /secret key does not match/,
  /passphrases are different/,
  /Wrong passphrase/,
];
let finished = false;

// Closing the window makes the app quit (main.ts); hold it until the report is printed.
app.on('will-quit', (event) => {
  if (!finished) event.preventDefault();
});

app.on('browser-window-created', (_e, win) => {
  win.webContents.on('console-message', (...args) => {
    const ev = args[0];
    const level = ev?.level ?? args[1];
    const message = String(ev?.message ?? args[2]);
    if ((level === 'error' || level === 3) && !message.includes('ExperimentalWarning') && !EXPECTED_ERRORS.some((re) => re.test(message)))
      consoleErrors.push(message);
  });

  win.webContents.once('did-finish-load', async () => {
    const fake = await fakeReady;
    const steps = require('./steps'); // reads the fake server URL from the environment
    // What `node` steps get: the fake Google, the output folder, and the app's own crypto module.
    const ctx = {
      fake,
      OUT,
      clipboard: require('electron').clipboard,
      crypto: require(path.join(__dirname, '..', '..', 'dist-electron', 'electron', 'sync', 'crypto.js')),
    };
    await wait(2500);
    for (const step of steps.filter((s) => !s.afterClose)) {
      if (win.isDestroyed()) break;
      try {
        if (step.main === 'close') win.close();
        const result = step.node ? await step.node(ctx) : step.js ? await win.webContents.executeJavaScript(step.js) : undefined;
        await wait(step.wait ?? 600);
        if (step.expect) {
          const ok = step.expect(result);
          console.log(`${ok ? 'PASS' : 'FAIL'}  ${step.name}`);
          if (!ok) failures.push(`${step.name}: ${JSON.stringify(result)}`);
        }
        if (step.shot && !win.isDestroyed()) {
          try {
            const img = await win.webContents.capturePage();
            fs.writeFileSync(path.join(OUT, 'shots', `${step.shot}.png`), img.toPNG());
          } catch (err) {
            // Chromium can fail a capture under GPU load ("UnknownVizError"): a missing picture is not a failed check.
            console.log(`WARN  screenshot ${step.shot} not saved: ${err.message}`);
          }
        }
      } catch (err) {
        if (!win.isDestroyed()) failures.push(`${step.name}: ${err.message}`);
      }
    }
    await wait(1000);
    if (!win.isDestroyed()) failures.push('window should be closed after confirming "Yes"');
    else console.log('PASS  window closed after confirming "Yes"');
    for (const step of steps.filter((s) => s.afterClose)) {
      let result;
      try {
        result = await step.node(ctx);
      } catch (err) {
        result = `threw: ${err.message}`;
      }
      const ok = step.expect(result);
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${step.name}`);
      if (!ok) failures.push(`${step.name}: ${JSON.stringify(result)}`);
    }
    fake.close();
    if (consoleErrors.length) failures.push(`console errors:\n  ${consoleErrors.join('\n  ')}`);

    console.log(`\nScreenshots: ${path.join(OUT, 'shots')}`);
    console.log(failures.length ? `\n${failures.length} FAILURE(S):\n- ${failures.join('\n- ')}` : '\nAll checks passed.');
    finished = true;
    app.exit(failures.length ? 1 : 0);
  });
});

require(path.join(__dirname, '..', '..', 'dist-electron', 'electron', 'main.js'));
