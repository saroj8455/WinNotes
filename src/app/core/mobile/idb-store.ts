import type { LocalData, LocalStore } from '../services/local-api';

const DB = 'winnotes';
const STORE = 'kv';

/** Tiny IndexedDB key/value store (Android app). Each write is one transaction: all or nothing. */
export class KeyValueDb {
  private db?: Promise<IDBDatabase>;

  constructor(private readonly name = DB) {}

  private open(): Promise<IDBDatabase> {
    return (this.db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(this.name, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(new Error(`Couldn't open the notes storage: ${req.error?.message}`));
    }));
  }

  async get<T>(key: string): Promise<T | undefined> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(new Error(`Couldn't read the notes storage: ${req.error?.message}`));
    });
  }

  async set(key: string, value: unknown): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite', { durability: 'strict' });
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(new Error(`Couldn't save on this phone: ${tx.error?.message ?? 'storage error'}`));
    });
  }
}

/** Notes + categories in IndexedDB, with an in-memory copy so lists and search stay fast. */
export class IdbNotesStore implements LocalStore {
  private cache?: LocalData;

  constructor(private readonly db: KeyValueDb) {}

  async read(): Promise<LocalData> {
    return (this.cache ??= (await this.db.get<LocalData>('data')) ?? { notes: [], categories: [] });
  }

  async write(data: LocalData): Promise<void> {
    await this.db.set('data', data);
    this.cache = data; // only after it is safely on disk
  }
}
