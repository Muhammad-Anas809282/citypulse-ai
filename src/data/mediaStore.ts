import { refusing } from './refusing'

/**
 * Where added photos and videos live. The demo keeps them in this browser (IndexedDB), because
 * localStorage is too small. A real service would upload to object storage and return a key.
 */
export interface MediaStorage {
  save(file: Blob): Promise<string>
  read(key: string): Promise<Blob | null>
  remove(keys: string[]): Promise<void>
  clear(): Promise<void>
}

const STORE = 'files'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('citypulse.media', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open()
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = work(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request?.result)
      transaction.onerror = transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

const inThisBrowser: MediaStorage = {
  async save(file) {
    const key = crypto.randomUUID()
    await run('readwrite', (store) => store.put(file, key))
    return key
  },
  read: async (key) => (await run<Blob>('readonly', (store) => store.get(key))) ?? null,
  async remove(keys) {
    if (keys.length) await run('readwrite', (store) => keys.forEach((k) => store.delete(k)))
  },
  clear: async () => void (await run('readwrite', (store) => store.clear())),
}
export const mediaStorage: MediaStorage = import.meta.env.VITE_DATA_MODE === 'live' ? refusing<MediaStorage>() : inThisBrowser
