/**
 * Fake Google for the e2e test: runs the REAL google-apps-script/Code.gs in a Node vm with
 * small in-memory stand-ins for DriveApp, SpreadsheetApp, PropertiesService, LockService and
 * ContentService, behind an HTTP server that answers POST /exec with a 302 like Google does.
 * Only what Code.gs uses is emulated. See docs/testing.md.
 */
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');

const SECRET = 'e2e-secret-0123456789abcdef';

function createGoogle() {
  let seq = 0;
  const id = (p) => `${p}${++seq}`;
  const props = {};
  const files = []; // { id, name, data, description, created, trashed, folderId }
  const folders = [];
  const sheets = {}; // name -> rows[][]
  let clock = Date.parse('2026-12-01T10:00:00Z');

  const iterator = (arr) => {
    let i = 0;
    return { hasNext: () => i < arr.length, next: () => arr[i++] };
  };
  const fileObj = (f) => ({
    getId: () => f.id,
    getName: () => f.name,
    getSize: () => Buffer.byteLength(f.data),
    getDateCreated: () => new Date(f.created),
    getDescription: () => f.description,
    setDescription: (d) => ((f.description = d), fileObj(f)),
    setTrashed: (t) => ((f.trashed = t), fileObj(f)),
    getBlob: () => ({ getDataAsString: () => f.data }),
  });
  const folderObj = (d) => ({
    getId: () => d.id,
    getUrl: () => `https://drive.google.com/drive/folders/${d.id}`,
    isTrashed: () => false,
    getFiles: () => iterator(files.filter((f) => f.folderId === d.id && !f.trashed).map(fileObj)),
    createFile: (name, data) => {
      const f = { id: id('file'), name, data, description: '', created: (clock += 1000), trashed: false, folderId: d.id };
      files.push(f);
      return fileObj(f);
    },
  });
  const range = (rows, r, c, h, w) => ({
    setValues: (vals) => {
      vals.forEach((v, i) => (rows[r - 1 + i] = v.slice()));
      return range(rows, r, c, h, w);
    },
    clearContent: () => (rows.splice(r - 1, h), range(rows, r, c, h, w)),
    setFontWeight: () => range(rows, r, c, h, w),
  });
  const sheetObj = (name) => {
    const rows = sheets[name];
    return {
      getRange: (r, c, h, w) => range(rows, r, c, h, w),
      appendRow: (v) => rows.push(v.slice()),
      getLastRow: () => rows.length,
      setFrozenRows: () => undefined,
    };
  };
  const spreadsheet = {
    getId: () => 'sheet1',
    getUrl: () => 'https://docs.google.com/spreadsheets/d/sheet1',
    getSheetByName: (n) => (sheets[n] ? sheetObj(n) : null),
    insertSheet: (n) => ((sheets[n] = []), sheetObj(n)),
  };

  const sandbox = {
    JSON,
    Math,
    Number,
    String,
    Date,
    Error,
    console,
    MimeType: { PLAIN_TEXT: 'text/plain' },
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => (props[k] = String(v)) }),
    },
    LockService: { getScriptLock: () => ({ waitLock: () => undefined, releaseLock: () => undefined }) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text) => ({ text, setMimeType() { return this; } }),
    },
    DriveApp: {
      getFolderById: (fid) => {
        const d = folders.find((x) => x.id === fid);
        if (!d) throw new Error('No folder');
        return folderObj(d);
      },
      getFoldersByName: (n) => iterator(folders.filter((x) => x.name === n).map(folderObj)),
      createFolder: (n) => {
        const d = { id: id('folder'), name: n };
        folders.push(d);
        return folderObj(d);
      },
    },
    SpreadsheetApp: { getActiveSpreadsheet: () => spreadsheet, openById: () => spreadsheet, create: () => spreadsheet },
  };
  vm.createContext(sandbox);
  let code = fs.readFileSync(path.join(__dirname, '..', '..', 'google-apps-script', 'Code.gs'), 'utf8');
  code = code.replace(/const SYNC_SECRET = '[^']*';/, `const SYNC_SECRET = '${SECRET}';`);
  vm.runInContext(code, sandbox, { filename: 'Code.gs' });

  return {
    doPost: (body) => sandbox.doPost({ postData: { contents: body } }).text,
    doGet: () => sandbox.doGet().text,
    /** Live (not trashed) backup files, newest first. */
    files: () => files.filter((f) => !f.trashed).sort((a, b) => b.created - a.created),
    trashed: () => files.filter((f) => f.trashed).length,
    sheet: (n) => sheets[n] ?? [],
  };
}

/** Starts the server on a free port. Resolves { url, secret, google, close }. */
function startFakeAppsScript() {
  const google = createGoogle();
  const pending = new Map();
  let n = 0;
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'POST' && u.pathname.endsWith('/exec')) {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const key = String(++n);
        pending.set(key, google.doPost(body));
        // Like Google: the answer lives at another URL, fetched with GET.
        res.writeHead(302, { Location: `/macros/echo?user_content_key=${key}` });
        res.end();
      });
      return;
    }
    if (req.method === 'GET' && u.pathname === '/macros/echo') {
      const text = pending.get(u.searchParams.get('user_content_key'));
      pending.delete(u.searchParams.get('user_content_key'));
      res.writeHead(text ? 200 : 404, { 'Content-Type': 'application/json' });
      res.end(text ?? '{}');
      return;
    }
    if (req.method === 'GET' && u.pathname.endsWith('/exec')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(google.doGet());
      return;
    }
    res.writeHead(404);
    res.end();
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ url: `http://127.0.0.1:${port}/macros/s/e2e-fake/exec`, secret: SECRET, google, close: () => server.close() });
    });
  });
}

module.exports = { startFakeAppsScript };
