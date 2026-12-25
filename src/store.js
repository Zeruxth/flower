// What stays on this machine between players: the seed an unfinished plant
// leaves, and the gallery. Nothing here talks to a server.
//
// The seed is small and lives in localStorage beside the saved game. A gallery
// entry carries a picture, and a few dozen of those are more than localStorage
// will hold, so the gallery is in IndexedDB.

export const SEED_KEY = 'flower.seed.v1';

export function leaveSeed(seed, storage = localStorage) {
  if (seed) storage.setItem(SEED_KEY, JSON.stringify(seed));
}

/** The seed waiting, if there is one. It is taken: the next player will not find it. */
export function takeSeed(storage = localStorage) {
  const raw = storage.getItem(SEED_KEY);
  if (!raw) return null;
  storage.removeItem(SEED_KEY);
  try {
    const seed = JSON.parse(raw);
    return seed?.segment?.segments?.length && seed.promptId ? seed : null;
  } catch { return null; }
}

/** How long nobody has to touch an unfinished plant before it is left behind. */
export const IDLE_MS = 4 * 60 * 1000;

export const abandoned = (lastTouched, now = Date.now(), limit = IDLE_MS) =>
  Number.isFinite(lastTouched) && now - lastTouched >= limit;

// ----------------------------------------------------------------- gallery --

const DB = 'flower.gallery';
const STORE = 'entries';

function open() {
  return new Promise((resolve, reject) => {
    const q = indexedDB.open(DB, 1);
    q.onupgradeneeded = () => q.result.createObjectStore(STORE, { keyPath: 'id' });
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => reject(q.error);
  });
}

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const q = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(q.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

/**
 * Hang a finished plant. `id` is the plant's own seed, and `add` refuses one
 * that is already there: once it is in the gallery it does not change.
 */
export async function hang(entry) {
  // ask the browser not to clear this away when it runs short of room
  navigator.storage?.persist?.().catch(() => {});
  try { await run('readwrite', (s) => s.add(entry)); } catch (err) {
    if (err?.name !== 'ConstraintError') throw err;
  }
}

/** Everything hung, newest first. */
export async function gallery() {
  return (await run('readonly', (s) => s.getAll())).sort((a, b) => b.at - a.at);
}

/** The record for a finished engine: exactly what the gallery shows, and the plant's form. */
export function entryFor(engine, image) {
  const { name, summary, reflection } = engine.archive;
  return {
    id: engine.seed, at: Date.now(), look: engine.look, name, summary,
    ...(reflection ? { reflection } : {}),
    image,
  };
}
