// Where finished plants are kept: IndexedDB, on this machine.
//
// localStorage holds five megabytes, and a plant with its picture is a few
// hundred kilobytes, so a day of an exhibition would fill it. This is still one
// browser on one computer. A gallery shared between players in different places
// needs a server, and that server would replace this file: the rest of the game
// only calls put, all and remove.

const DB = 'flower';
const PLANTS = 'plants';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(PLANTS, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class PlantStore {
  /** `lasting` false keeps everything in memory: a sandbox, or a check. */
  constructor(lasting = true) {
    this.memory = new Map();
    this.db = lasting && typeof indexedDB !== 'undefined'
      ? open().catch((err) => { console.warn('[flower] the gallery will not outlast this visit', err); return null; })
      : Promise.resolve(null);
  }

  async _run(mode, act) {
    const db = await this.db;
    if (!db) return undefined;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(PLANTS, mode);
      const req = act(tx.objectStore(PLANTS));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }

  async put(plant) {
    // in memory as well until it is known to be written, so a full disk costs
    // the plant its future and not its place in the gallery today
    this.memory.set(plant.id, plant);
    if (!await this.db) return;
    await this._run('readwrite', (s) => s.put(plant));
    this.memory.delete(plant.id);
  }

  /** Every plant, the newest first. */
  async all() {
    let kept = [];
    try { kept = await this._run('readonly', (s) => s.getAll()) || []; } catch (err) { console.warn('[flower] gallery could not be read', err); }
    return [...kept, ...this.memory.values()].sort((a, b) => b.at - a.at);
  }

  async remove(id) {
    this.memory.delete(id);
    await this._run('readwrite', (s) => s.delete(id));
  }
}
