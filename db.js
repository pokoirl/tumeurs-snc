// Stockage local (IndexedDB). Rien ne quitte le téléphone.
// kv    : book, settings, plan (séance du jour), overrides (jours fériés corrigés), seenVersion
// state : une entrée par carte vue { id, S, D, reps, lapses, last, due }

const DB_NAME = 'tumeurs-snc';
let dbp;

function open() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('kv');
      r.result.createObjectStore('state', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const out = fn(s);
    t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
    t.onerror = () => rej(t.error);
  });
}

export const kvGet = k => tx('kv', 'readonly', s => s.get(k));
export const kvSet = (k, v) => tx('kv', 'readwrite', s => s.put(v, k));
export const stateAll = () => tx('state', 'readonly', s => s.getAll());
export const statePut = v => tx('state', 'readwrite', s => s.put(v));
export async function stateReplaceAll(list) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction('state', 'readwrite');
    const s = t.objectStore('state');
    s.clear();
    for (const v of list) s.put(v);
    t.oncomplete = res; t.onerror = () => rej(t.error);
  });
}

// Demande à Android de ne pas effacer ces données quand l'espace manque
export async function askPersist() {
  try { return navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false; }
  catch { return false; }
}
