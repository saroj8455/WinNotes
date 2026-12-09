import { backupFileName, checkSyncUrl, clampKeep, parseBackup, snapshotSignature } from '@shared/backup';

const valid = () => ({
  format: 'winnotes-backup',
  version: 1,
  appVersion: '0.6.0',
  createdAt: '2026-12-09T10:00:00.000Z',
  device: 'PC',
  categories: [{ id: 3, name: 'Work', color: 'sky', createdAt: '2026-11-01T00:00:00.000Z' }],
  notes: [
    { id: 7, title: ' Plan ', content: '<p>Hi</p>', pinned: true, categoryId: 3, createdAt: '2026-11-02T00:00:00.000Z', updatedAt: '2026-11-03T00:00:00.000Z' },
    { id: 8, title: 'Loose', content: '', pinned: false, categoryId: null, createdAt: '2026-11-02T00:00:00.000Z', updatedAt: '2026-11-02T00:00:00.000Z' },
  ],
});

describe('shared/backup', () => {
  describe('parseBackup', () => {
    it('accepts a valid backup (object or JSON text) and cleans it', () => {
      for (const input of [valid(), JSON.stringify(valid())]) {
        const s = parseBackup(input);
        expect(s.notes.length).toBe(2);
        expect(s.notes[0].title).toBe('Plan');
        expect(s.notes[0].categoryId).toBe(3);
        expect(s.notes[1].categoryId).toBeNull();
        expect(s.categories[0].color).toBe('sky');
      }
    });

    it('rejects things that are not WinNotes backups', () => {
      expect(() => parseBackup('not json')).toThrowError(/not JSON/);
      expect(() => parseBackup({ format: 'other' })).toThrowError(/not a WinNotes backup/);
      expect(() => parseBackup({ ...valid(), version: 2 })).toThrowError(/unsupported version/);
    });

    it('rejects broken references and duplicates', () => {
      const b = valid();
      b.notes[1].categoryId = 99 as unknown as null;
      expect(() => parseBackup(b)).toThrowError(/missing category/);
      const d = valid();
      d.notes[1].id = 7;
      expect(() => parseBackup(d)).toThrowError(/appears twice/);
      const c = valid();
      c.categories.push({ ...c.categories[0], id: 4, name: 'WORK' });
      expect(() => parseBackup(c)).toThrowError(/appears twice/);
    });

    it('rejects bad titles and dates', () => {
      const t = valid();
      t.notes[0].title = '   ';
      expect(() => parseBackup(t)).toThrowError(/bad title/);
      const d = valid();
      d.notes[0].updatedAt = 'yesterday';
      expect(() => parseBackup(d)).toThrowError(/bad dates/);
    });

    it('falls back to a safe colour for unknown ones', () => {
      const b = valid();
      b.categories[0].color = 'neon';
      expect(parseBackup(b).categories[0].color).toBe('slate');
    });
  });

  it('signature changes with the data, not with when the backup was made', () => {
    const a = parseBackup(valid());
    const later = parseBackup({ ...valid(), createdAt: '2027-01-01T00:00:00.000Z' });
    expect(snapshotSignature(a)).toBe(snapshotSignature(later));
    const edited = valid();
    edited.notes[0].content = '<p>Hi!</p>';
    expect(snapshotSignature(parseBackup(edited))).not.toBe(snapshotSignature(a));
  });

  it('accepts only Apps Script web app URLs (and localhost for tests)', () => {
    expect(checkSyncUrl(' https://script.google.com/macros/s/AKfycb-x_1/exec ')).toBe('https://script.google.com/macros/s/AKfycb-x_1/exec');
    expect(checkSyncUrl('https://script.google.com/a/macros/example.com/s/AKf/exec')).toContain('/a/macros/');
    expect(checkSyncUrl('http://127.0.0.1:5000/macros/s/x/exec')).toContain('127.0.0.1');
    expect(checkSyncUrl('')).toBe('');
    expect(() => checkSyncUrl('https://script.google.com/macros/s/AKf/dev')).toThrowError(/\/exec/);
    expect(() => checkSyncUrl('http://script.google.com/macros/s/AKf/exec')).toThrowError();
    expect(() => checkSyncUrl('https://evil.example/macros/s/AKf/exec')).toThrowError();
    expect(() => checkSyncUrl('not a url')).toThrowError(/not a valid address/);
  });

  it('clamps "backups to keep" and names files sortably', () => {
    expect(clampKeep(0)).toBe(1);
    expect(clampKeep(500)).toBe(50);
    expect(clampKeep('abc')).toBe(10);
    expect(backupFileName(new Date(2026, 11, 9, 7, 5, 3), true)).toBe('winnotes-backup-2026-12-09_07-05-03.enc.json');
    expect(backupFileName(new Date(2026, 0, 1, 0, 0, 0), false)).toBe('winnotes-backup-2026-01-01_00-00-00.json');
  });
});
