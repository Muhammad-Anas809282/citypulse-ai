import { FileProblem } from '@/lib/photo'
import { http, ServerRefusal } from './live/http'

export type PhotoSize = 'small' | 'large'

/**
 * Where added photos and videos live. The demo keeps them in this browser (IndexedDB), because
 * localStorage is too small. A live build sends photos to the server, and the key is the server's id.
 */
export interface MediaStorage {
  save(file: Blob): Promise<string>
  read(key: string): Promise<Blob | null>
  /** An address a page can show. Null when the file is not to be had. The demo has one size only. */
  addressOf(key: string, size?: PhotoSize): Promise<string | null>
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

/** One address per file for the whole visit, so the same photo is never read twice. */
const addresses = new Map<string, Promise<string | null>>()

const inThisBrowser: MediaStorage = {
  async save(file) {
    const key = crypto.randomUUID()
    await run('readwrite', (store) => store.put(file, key))
    return key
  },
  read: async (key) => (await run<Blob>('readonly', (store) => store.get(key))) ?? null,
  addressOf(key) {
    let address = addresses.get(key)
    if (!address) {
      address = inThisBrowser.read(key).then((file) => (file ? URL.createObjectURL(file) : null), () => null)
      addresses.set(key, address)
    }
    return address
  },
  async remove(keys) {
    if (keys.length) await run('readwrite', (store) => keys.forEach((k) => store.delete(k)))
  },
  clear: async () => void (await run('readwrite', (store) => store.clear())),
}
/** A weak connection needs time to send a photo. */
const SENDING = 120_000

const fileAt = (key: string, size: PhotoSize) => `/api/v1/media/${encodeURIComponent(key)}/file?size=${size}`
const forget = (key: string) => http.delete(`/media/${encodeURIComponent(key)}`)

/** What the server refused in words a person can act on. Anything else may work the next time. */
function problemFrom(error: unknown): unknown {
  if (!(error instanceof ServerRefusal) || error.status >= 500 || error.status === 409) return error
  return new FileProblem(error.status === 401 ? 'Sign in first, then add your photo.' : error.message)
}

const onTheServer: MediaStorage = {
  async save(file) {
    let made: { id: string; upload: { url: string; headers: Record<string, string> } } | undefined
    try {
      made = await http.post<NonNullable<typeof made>>('/media', { type: file.type, bytes: file.size })
      const sent = await fetch(made.upload.url, { method: 'PUT', headers: made.upload.headers, body: file, signal: AbortSignal.timeout(SENDING) })
      if (!sent.ok) throw new Error('The photo did not arrive.')
      await http.post(`/media/${made.id}/finish`)
      return made.id
    } catch (error) {
      // A half-sent photo is no use. The server would also forget it by itself.
      if (made) void forget(made.id).catch(() => undefined)
      throw problemFrom(error)
    }
  },
  async read(key) {
    const res = await fetch(fileAt(key, 'large'))
    return res.ok ? res.blob() : null
  },
  addressOf: async (key, size = 'large') => fileAt(key, size),
  remove: async (keys) => void (await Promise.all(keys.map(forget))),
  // Nothing is kept in this browser.
  clear: async () => undefined,
}

export const mediaStorage: MediaStorage = import.meta.env.VITE_DATA_MODE === 'live' ? onTheServer : inThisBrowser
