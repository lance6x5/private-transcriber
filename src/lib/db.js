/**
 * IndexedDB storage for transcripts (and, only if the user turns it on,
 * their audio). All calls are wrapped so a blocked or missing IndexedDB
 * degrades to an in-memory store instead of breaking the app.
 */
const DB_NAME = 'hushscribe';
const DB_VERSION = 1;
const STORE = 'transcripts';

let dbPromise = null;
const memory = new Map(); // fallback when IndexedDB is unavailable
let usingMemory = false;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') throw new Error('no indexedDB');
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const s = db.createObjectStore(STORE, { keyPath: 'id' });
          s.createIndex('updatedAt', 'updatedAt');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        usingMemory = true;
        resolve(null);
      };
      req.onblocked = () => {
        usingMemory = true;
        resolve(null);
      };
    } catch {
      usingMemory = true;
      resolve(null);
    }
  });
  return dbPromise;
}

function tx(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const store = t.objectStore(STORE);
    let result;
    Promise.resolve(fn(store, (r) => (result = r))).catch(reject);
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error || new Error('Storage error'));
    t.onabort = () => reject(t.error || new Error('Storage aborted (is the disk full?)'));
  });
}

const reqP = (r) => new Promise((res, rej) => ((r.onsuccess = () => res(r.result)), (r.onerror = () => rej(r.error))));

export function isMemoryOnly() {
  return usingMemory;
}

/** All transcripts, newest first. */
export async function listTranscripts() {
  try {
    const db = await open();
    if (!db) return [...memory.values()].sort((a, b) => b.updatedAt - a.updatedAt);
    const all = await tx(db, 'readonly', async (s, set) => set(await reqP(s.getAll())));
    return (all || []).sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [...memory.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  }
}

export async function getTranscript(id) {
  try {
    const db = await open();
    if (!db) return memory.get(id) || null;
    return (await tx(db, 'readonly', async (s, set) => set(await reqP(s.get(id))))) || null;
  } catch {
    return memory.get(id) || null;
  }
}

export async function putTranscript(t) {
  try {
    const db = await open();
    if (!db) {
      memory.set(t.id, t);
      return t;
    }
    await tx(db, 'readwrite', (s) => s.put(t));
    return t;
  } catch (err) {
    memory.set(t.id, t);
    throw new Error(`Could not save to this browser's storage: ${err?.message || err}`);
  }
}

export async function putMany(list) {
  const db = await open();
  if (!db) {
    for (const t of list) memory.set(t.id, t);
    return;
  }
  await tx(db, 'readwrite', (s) => {
    for (const t of list) s.put(t);
  });
}

export async function deleteTranscript(id) {
  memory.delete(id);
  try {
    const db = await open();
    if (db) await tx(db, 'readwrite', (s) => s.delete(id));
  } catch {
    /* ignore */
  }
}

export async function clearTranscripts() {
  memory.clear();
  try {
    const db = await open();
    if (db) await tx(db, 'readwrite', (s) => s.clear());
  } catch {
    /* ignore */
  }
}
