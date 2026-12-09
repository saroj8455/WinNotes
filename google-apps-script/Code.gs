/**
 * WinNotes backup endpoint: Google Apps Script web app.
 * Setup guide: docs/google-sync.md (https://github.com/saroj8455/WinNotes/blob/main/docs/google-sync.md)
 *
 * 1. Open a new Google Sheet (https://sheets.new) → Extensions → Apps Script.
 * 2. Replace everything in Code.gs with this file and click Save.
 *    (WinNotes → Settings → "Copy Apps Script code" puts your secret on the line below for you.)
 * 3. Deploy → New deployment → type "Web app" → Execute as: Me, Who has access: Anyone → Deploy,
 *    allow the access it asks for, and copy the Web app URL (ends with /exec) into WinNotes.
 *
 * What it does: each backup is one JSON file in the Drive folder "WinNotes Backups" (older
 * files beyond the "keep" count go to the Drive bin). This Sheet gets a "Backups" log and,
 * for unencrypted backups only, a "Notes" index. Nobody can use the URL without the secret.
 */

// The secret key from WinNotes → Settings. A Script Property named SYNC_SECRET overrides it.
const SYNC_SECRET = 'paste-your-secret-key-here';

const FOLDER_NAME = 'WinNotes Backups';
const LOG_SHEET = 'Backups';
const INDEX_SHEET = 'Notes';
const MAX_KEEP = 50;

function doGet() {
  return json_({ ok: true, app: 'WinNotes', message: 'WinNotes sync endpoint is running. Use the WinNotes app to back up.' });
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'Bad request.' });
  }
  if (!checkSecret_(req.secret)) {
    return json_({ ok: false, error: 'The secret key does not match the one in the Apps Script. Copy the script again from WinNotes Settings, or fix the key.' });
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000); // one backup at a time
  } catch (err) {
    return json_({ ok: false, error: 'Another backup is running. Try again in a moment.' });
  }
  try {
    switch (req.action) {
      case 'ping':
        return json_(ping_());
      case 'backup':
        return json_(backup_(req));
      case 'list':
        return json_({ ok: true, backups: listBackups_() });
      case 'restore':
        return json_(restore_(req));
      default:
        return json_({ ok: false, error: 'Unknown action.' });
    }
  } catch (err) {
    return json_({ ok: false, error: 'Apps Script error: ' + (err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function checkSecret_(given) {
  const prop = PropertiesService.getScriptProperties().getProperty('SYNC_SECRET');
  const expected = prop || SYNC_SECRET;
  if (!expected || expected === 'paste-your-secret-key-here' || typeof given !== 'string') return false;
  if (given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

function ping_() {
  return { ok: true, folderUrl: folder_().getUrl(), sheetUrl: sheet_().getUrl(), backups: listBackups_().length };
}

function backup_(req) {
  if (typeof req.name !== 'string' || !/^winnotes-backup-[\w.-]+\.json$/.test(req.name)) throw new Error('Bad file name.');
  if (typeof req.data !== 'string' || !req.data) throw new Error('Empty backup.');
  const meta = req.meta || {};
  const keep = Math.max(1, Math.min(MAX_KEEP, Math.round(Number(req.keep) || 10)));

  const file = folder_().createFile(req.name, req.data, MimeType.PLAIN_TEXT);
  file.setDescription(JSON.stringify({
    device: String(meta.device || '').slice(0, 60),
    noteCount: Number(meta.noteCount) || 0,
    categoryCount: Number(meta.categoryCount) || 0,
    encrypted: meta.encrypted === true,
    appVersion: String(meta.appVersion || ''),
  }));

  // Keep the newest `keep` backups; older ones go to the Drive bin (recoverable for 30 days).
  const all = listFiles_();
  for (let i = keep; i < all.length; i++) all[i].setTrashed(true);

  const ss = sheet_();
  const log = sheetNamed_(ss, LOG_SHEET, ['Backed up (UTC)', 'File', 'Device', 'Notes', 'Categories', 'Encrypted', 'Size (bytes)', 'App version']);
  log.appendRow([new Date().toISOString(), req.name, String(meta.device || ''), Number(meta.noteCount) || 0,
    Number(meta.categoryCount) || 0, meta.encrypted === true ? 'yes' : 'no', file.getSize(), String(meta.appVersion || '')]);
  writeIndex_(ss, meta.encrypted === true ? null : req.data);

  return { ok: true, id: file.getId(), name: req.name, sizeBytes: file.getSize() };
}

/** "Notes" sheet: one row per note of the latest unencrypted backup (titles only, no content). */
function writeIndex_(ss, data) {
  const sheet = sheetNamed_(ss, INDEX_SHEET, ['Title', 'Category', 'Pinned', 'Created (UTC)', 'Updated (UTC)']);
  if (sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, 5).clearContent();
  if (data === null) {
    sheet.getRange(2, 1, 1, 5).setValues([['(latest backup is encrypted: titles are not shown here)', '', '', '', '']]);
    return;
  }
  let snap;
  try {
    snap = JSON.parse(data);
  } catch (err) {
    return;
  }
  const cats = {};
  (snap.categories || []).forEach(function (c) { cats[c.id] = c.name; });
  const rows = (snap.notes || []).map(function (n) {
    return [String(n.title || ''), cats[n.categoryId] || '', n.pinned ? 'yes' : '', String(n.createdAt || ''), String(n.updatedAt || '')];
  });
  if (rows.length) sheet.getRange(2, 1, rows.length, 5).setValues(rows);
}

function listFiles_() {
  const files = [];
  const it = folder_().getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (/^winnotes-backup-.*\.json$/.test(f.getName())) files.push(f);
  }
  files.sort(function (a, b) { return b.getDateCreated().getTime() - a.getDateCreated().getTime(); });
  return files;
}

function listBackups_() {
  return listFiles_().map(function (f) {
    let meta = {};
    try { meta = JSON.parse(f.getDescription() || '{}'); } catch (err) { meta = {}; }
    return { id: f.getId(), name: f.getName(), createdAt: f.getDateCreated().toISOString(), sizeBytes: f.getSize(), meta: meta };
  });
}

function restore_(req) {
  const files = listFiles_();
  if (!files.length) throw new Error('There are no backups in the "' + FOLDER_NAME + '" folder yet.');
  // Only files from our own folder can be read: an id from anywhere else is refused.
  const file = req.id ? files.filter(function (f) { return f.getId() === req.id; })[0] : files[0];
  if (!file) throw new Error('That backup no longer exists. Refresh the list and pick another one.');
  return { ok: true, id: file.getId(), name: file.getName(), createdAt: file.getDateCreated().toISOString(), data: file.getBlob().getDataAsString() };
}

function folder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('FOLDER_ID');
  if (id) {
    try {
      const f = DriveApp.getFolderById(id);
      if (!f.isTrashed()) return f;
    } catch (err) { /* deleted: make a new one */ }
  }
  const found = DriveApp.getFoldersByName(FOLDER_NAME);
  const folder = found.hasNext() ? found.next() : DriveApp.createFolder(FOLDER_NAME);
  props.setProperty('FOLDER_ID', folder.getId());
  return folder;
}

/** The Sheet this script is attached to, or one it creates when it is a standalone script. */
function sheet_() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SHEET_ID');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (err) { /* deleted */ }
  }
  const ss = SpreadsheetApp.create('WinNotes Backups');
  props.setProperty('SHEET_ID', ss.getId());
  return ss;
}

function sheetNamed_(ss, name, header) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
