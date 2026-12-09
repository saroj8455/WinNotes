# Google Drive backup & restore

WinNotes keeps your notes on your computer. With Google Drive backup you also keep copies in **your own Google
account**, so you can get your notes back if the computer breaks, or move them to a new one.

- Every person uses **their own** Google account and their own setup. Nobody can see anybody else's notes.
- Backups are **encrypted with your passphrase** before they leave your computer (recommended, on by default).
  Google stores only scrambled data.
- It is **backup + restore**, not live sync: a restore **replaces** the notes on this computer with the backup.

## One-time setup (about 5 minutes)

You need a Google account. Do this once per computer and Google account.

1. **WinNotes → Settings → Google Drive backup.** Click **Generate** (makes a secret key), choose a
   **passphrase** (type it twice; write it down somewhere safe), then click **Save settings**.
2. Click **Copy Apps Script code**. Your secret key is already filled into the code.
3. Open <https://sheets.new> (a new Google Sheet). Name it e.g. "WinNotes Backups".
   Menu **Extensions → Apps Script**. Delete everything in `Code.gs`, paste, and click **Save** (disk icon).
4. Click **Deploy → New deployment**. Click the gear next to "Select type" → **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Click **Deploy**, then **Authorize access**, pick your account, **Advanced → Go to … (unsafe) → Allow**.
     (Google shows "unsafe" for any script you wrote yourself that Google hasn't reviewed. It is your own script.)
5. Copy the **Web app URL** (starts with `https://script.google.com/macros/s/` and ends with `/exec`).
   Paste it into **Apps Script web app URL** in WinNotes, click **Save settings**, then **Test connection**.

"Who has access: Anyone" only means the URL can be called without a Google sign-in. Every request must carry your
secret key; without it the script refuses to do anything.

## Everyday use

| What | How |
|---|---|
| Back up now | Cloud button in the top bar, or Settings → **Back up now** |
| Automatic | On by default: when you close WinNotes (after "Yes"), it backs up **if notes changed** since the last backup |
| How many are kept | Settings → **Backups to keep** (default 10). Older ones go to the Google Drive bin (recoverable for 30 days) |
| Where they are | Google Drive folder **WinNotes Backups**: one `winnotes-backup-<date>_<time>[.enc].json` file per backup |
| Log | Your Sheet gets a **Backups** tab (date, device, counts, size). For unencrypted backups a **Notes** tab lists titles |

If a backup on close fails (no internet), WinNotes asks whether to close anyway or stay open.

## Restore (after a crash, or on a new computer)

1. Install WinNotes. Settings → Google Drive backup: paste the **same Web app URL**, the **same secret key**
   (Apps Script editor → `Code.gs` → the line `const SYNC_SECRET = '…'`) and the **same passphrase**. Save.
2. Click **Restore…**, pick a backup (the newest is selected), click **Restore…**, and confirm.

Before replacing anything WinNotes saves a **safety copy** of the current notes in
`%APPDATA%\WinNotes\data\backups\before-restore-<time>.db` (the newest 5 are kept). A wrong passphrase or a damaged
file is detected **before** anything changes.

## Sharing WinNotes with friends

Give them the installer. Each friend does the setup above with **their** Google account: their own Sheet, script,
URL, secret key and passphrase. Never share your secret key or passphrase. Your URL alone is useless without the key.

## Troubleshooting

| Message | Fix |
|---|---|
| "returned a web page instead of data" | Deployment access is not **Anyone**, or you copied the editor URL. Deploy → Manage deployments → Edit → Who has access: Anyone, and copy the `/exec` URL |
| "secret key does not match" | Copy the script again from WinNotes (Settings → Copy Apps Script code), paste it, **Deploy → Manage deployments → Edit → Version: New version → Deploy** |
| "web app URL was not found" | The deployment was deleted. Make a new deployment and paste the new URL |
| "Wrong passphrase" | Enter the passphrase used when that backup was made. Without it the backup can't be opened |
| Changed the script but nothing changed | Apps Script serves the **deployed version**: Manage deployments → Edit → Version: **New version** → Deploy |

## How it works (developers)

```
Renderer (Settings card, header button, close dialog)
  └─ SyncService ── window.api.sync.* ── IPC sync:* ──> electron/sync/index.ts (main process)
        BackupRepository.read()  → snapshot JSON {format:'winnotes-backup', version:1, categories, notes}
        crypto.ts (optional)     → gzip → AES-256-GCM, key = scrypt(passphrase, salt; N=2^15, r=8, p=1)
        client.ts                → POST {action, secret, …} to the /exec URL (follows Google's 302)
                                     └─ google-apps-script/Code.gs (user's account): Drive folder + Sheet log
  restore: download → decrypt → parseBackup() validates everything → VACUUM INTO safety copy
           → one transaction: delete all + insert backup (ids and timestamps kept, content_text recomputed)
```

- **Settings** live in `%APPDATA%\WinNotes\sync.json`, not in SQLite (a restore must not overwrite them). The secret
  key and passphrase are sealed with Electron `safeStorage` (Windows DPAPI: only this Windows user can read them).
  The renderer never receives them back: `SyncSettings` only says `hasSecret` / `hasPassphrase`.
- **Network calls run in the main process**; the renderer CSP still allows no remote connections.
- **URL check** (`checkSyncUrl` in `shared/backup.ts`): `https://script.google.com/macros/s/…/exec` (also the
  Workspace form `/a/macros/<domain>/s/…/exec`); `http://localhost`/`127.0.0.1` only for tests.
- **Change detection:** `snapshotSignature()` of notes + categories; the close-time backup is skipped when it equals
  the last uploaded (or restored) data.
- **Script actions:** `ping`, `backup` (create file, trim to `keep`, log, index), `list`, `restore` (newest or by id,
  only files inside its own folder). One request at a time (`LockService`). The secret can also be set as the Script
  Property `SYNC_SECRET` instead of editing the code.
- **Tests:** unit tests for `shared/backup.ts`; e2e runs the **real `Code.gs`** in a Node sandbox with in-memory
  Drive/Sheets stand-ins behind a local server that answers with Google's 302 redirect
  (`tools/e2e/fake-apps-script.js`). See [testing.md](testing.md).
