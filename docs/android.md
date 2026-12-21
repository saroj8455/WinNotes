# Android app

The same Angular app, packaged with **Capacitor 8**. Notes live on the phone; they come from, and go back to, the
user's own Google Drive through the same Apps Script as the desktop app ([google-sync.md](google-sync.md)).

## Connect a phone (user)
1. Settings → **Google Drive backup** (or the cloud button in the header).
2. Paste the **web app URL** used on the computer.
3. Paste the **secret key**: Google Sheet → Extensions → Apps Script, the text between the quotes after `SYNC_SECRET`.
4. Type the **same passphrase** as on the computer → **Save settings** → **Get notes…**.

"Get notes" replaces the notes on the phone. "Back up now" on the phone adds a new backup that the computer can restore.
There is no merge: the last restore wins. An empty phone refuses to back up.

## Build and install (developer)
Needs JDK 21 (`JAVA_HOME`), Android SDK 36 and a phone with USB debugging.

```
npm run android:build      # ng build + cap sync + gradlew assembleDebug
npm run android:install    # adb install -r (adb must be on PATH)
```
APK: `android/app/build/outputs/apk/debug/app-debug.apk`. The version comes from `package.json`.
This is a **debug** build. A release for others needs a signing key (keep it out of git) and `assembleRelease`.
`android/local.properties` (`sdk.dir=…`) is per machine and ignored by git.

## How it works
| Part | Where |
|---|---|
| Same `WinNotesApi` as `window.api` | `src/app/core/mobile/mobile-api.ts` |
| Notes + categories in IndexedDB | `idb-store.ts`, rules in `core/services/local-api.ts` |
| Encryption compatible with the desktop | `backup-crypto.ts` (WebCrypto + `@noble/hashes` scrypt) |
| Network | `CapacitorHttp` (native), so the page CSP stays strict |
| Secret + passphrase | `WinNotesNativePlugin.java`: AES key in the Android Keystore |
| Back button, status bar icons, save when leaving the app | `mobile-shell.service.ts` |
| Phone layout switch | `viewport.service.ts` → `.handset` on `<body>`, `vp.handset()` in templates |
| Icon, splash, colours | `android/app/src/main/res` (vector artwork from `logo.svg`) |

- **Edge to edge:** `.app-frame` pads by `--wn-safe-*` and paints `--wn-surface` behind the status and gesture bars.
  Anything attached to `<body>` (dialogs, TinyMCE dialogs) must pad itself too; see `styles.scss` and `_tinymce.scss`.
- **Back button:** editor dialog → overlay → drawer → editor (asks about unsaved changes) → Overview → leaves the app.
- **Leaving with unsaved text:** it is stored quietly; "Discard" afterwards puts the old text back.
- Debug builds allow `http://127.0.0.1` so tests can reach the fake Apps Script over `adb reverse`.
- The log line "Error injecting safe area CSS" at startup comes from Capacitor and is harmless.
