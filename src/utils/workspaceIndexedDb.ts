/**
 * Lightweight IndexedDB key-value persistence for workspace documents, groups,
 * and version histories. Eliminates mobile localStorage 5MB quota truncation
 * while keeping writes serialized per key.
 */

const DB_NAME = 'easymd_workspace_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';

export interface StoredRecord<T> {
  items: T[];
  savedAt: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;
const writeQueueByKey = new Map<string, Promise<void>>();

function isIndexedDbSupported(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openWorkspaceDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbSupported()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function clonePlain<T>(value: T): T {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

export async function idbReadRecord<T>(key: string): Promise<{ items: T[]; savedAt: number; exists: boolean } | null> {
  const db = await openWorkspaceDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const val = req.result as StoredRecord<T> | undefined;
        if (val && Array.isArray(val.items)) {
          resolve({
            items: val.items,
            savedAt: Number(val.savedAt || 0),
            exists: true
          });
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function idbWriteRecord<T>(key: string, items: T[], savedAt = Date.now()): Promise<void> {
  const payload: StoredRecord<T> = {
    items: clonePlain(Array.isArray(items) ? items : []),
    savedAt: Number(savedAt || Date.now())
  };

  const prev = writeQueueByKey.get(key) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(async () => {
      const db = await openWorkspaceDb();
      if (!db) return;
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          store.put(payload, key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.onabort = () => resolve();
        } catch {
          resolve();
        }
      });
    });

  writeQueueByKey.set(key, next);
  return next;
}

export async function idbReadValue<T>(key: string): Promise<T | null> {
  const db = await openWorkspaceDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        resolve(req.result === undefined ? null : (req.result as T));
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function idbWriteValue<T>(key: string, value: T): Promise<void> {
  const payload = clonePlain(value);
  const prev = writeQueueByKey.get(key) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(async () => {
      const db = await openWorkspaceDb();
      if (!db) return;
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          store.put(payload, key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.onabort = () => resolve();
        } catch {
          resolve();
        }
      });
    });

  writeQueueByKey.set(key, next);
  return next;
}

export function idbDeleteValue(key: string): Promise<void> {
  const prev = writeQueueByKey.get(key) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(async () => {
      const db = await openWorkspaceDb();
      if (!db) return;
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          store.delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.onabort = () => resolve();
        } catch {
          resolve();
        }
      });
    });

  writeQueueByKey.set(key, next);
  return next;
}

