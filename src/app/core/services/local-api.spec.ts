import { readScriptAnswer, toRemoteBackups } from '@shared/apps-script';
import { createLocalApi, type LocalData } from './local-api';

function memoryStore(data: LocalData = { notes: [], categories: [] }) {
  return {
    read: async () => structuredClone(data),
    write: async (d: LocalData) => {
      await new Promise((r) => setTimeout(r, 1)); // slow disk: exposes lost updates
      data = structuredClone(d);
    },
  };
}

describe('local-api (Android + browser preview)', () => {
  it('keeps every note when several are saved at once, newest first', async () => {
    const api = createLocalApi(memoryStore());
    await Promise.all(['a', 'b', 'c'].map((title) => api.notes.create({ title, content: '<p>x</p>' })));
    const list = await api.notes.list();
    expect(list.map((n) => n.title)).toEqual(['c', 'b', 'a']);
    expect(new Set(list.map((n) => n.id)).size).toBe(3);
  });

  it('searches titles and text, and refuses an empty title', async () => {
    const api = createLocalApi(memoryStore());
    await api.notes.create({ title: 'Groceries', content: '<p>Coffee <b>beans</b></p>' });
    expect((await api.notes.list({ search: 'coffee beans' })).length).toBe(1);
    expect((await api.notes.list({ search: 'tea' })).length).toBe(0);
    await expectAsync(api.notes.create({ title: '  ', content: '' })).toBeRejected();
  });
});

describe('apps-script answers', () => {
  it('returns the body, and explains sign-in pages and script errors', () => {
    expect(readScriptAnswer<{ backups: number }>(200, '{"ok":true,"backups":2}').backups).toBe(2);
    expect(() => readScriptAnswer(200, '<html>Sign in</html>')).toThrowError(/Who has access/);
    expect(() => readScriptAnswer(200, { ok: false, error: 'nope' })).toThrowError('nope');
    expect(() => readScriptAnswer(404, '')).toThrowError(/not found/);
  });

  it('reads backup details defensively', () => {
    expect(toRemoteBackups(undefined)).toEqual([]);
    expect(toRemoteBackups([{ id: 'x', name: 'winnotes-backup-1.enc.json' }])[0]).toEqual(
      jasmine.objectContaining({ id: 'x', encrypted: true, noteCount: null, device: null }),
    );
  });
});
