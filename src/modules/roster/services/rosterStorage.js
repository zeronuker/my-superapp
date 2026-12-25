// Roster storage on the device: IndexedDB, same commit-confirmed approach as briefingStorage.js.
// 'rosters' holds one record per person-month ({ id, roster, pdf, addedAt }); 'meta' holds the
// strip order + master, the expiry list, each qualification's attached file and the copies of viewed sync codes ({ k, ...value }).
const DB_NAME = 'cb-rosters'
const ROSTERS = 'rosters'
const META = 'meta'

let dbPromise = null
function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return }
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        req.result.createObjectStore(ROSTERS, { keyPath: 'id' })
        req.result.createObjectStore(META, { keyPath: 'k' })
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    dbPromise.catch(() => { dbPromise = null })
  }
  return dbPromise
}

// Resolves only once the transaction has committed, so "resolved" means the data is on disk.
function run(store, mode, action) {
  return openDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode)
    const req = action(tx.objectStore(store))
    tx.oncomplete = () => resolve(req.result)
    tx.onabort = () => reject(tx.error || req.error || new Error('IndexedDB transaction aborted'))
  }))
}

export const rosterDb = {
  getAll: () => run(ROSTERS, 'readonly', s => s.getAll()),
  put: rec => run(ROSTERS, 'readwrite', s => s.put(rec)),
  remove: id => run(ROSTERS, 'readwrite', s => s.delete(id)),
  getMeta: k => run(META, 'readonly', s => s.get(k)).then(v => v ?? null),
  putMeta: (k, value) => run(META, 'readwrite', s => s.put({ ...value, k })),
  metaKeys: () => run(META, 'readonly', s => s.getAllKeys()),
  removeMeta: k => run(META, 'readwrite', s => s.delete(k)),
}
