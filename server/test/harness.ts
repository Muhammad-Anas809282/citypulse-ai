import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { vi } from 'vitest'
import type { CommunityEvent } from '@/domain/types'
import { createApp } from '../src/app'
import { readConfig, type Config } from '../src/core/config'
import { hashOf, newToken } from '../src/core/crypto'
import { connect } from '../src/core/db'
import type { Deps, Files } from '../src/core/deps'
import { makeIndexes } from '../src/core/indexes'
import { openLive } from '../src/core/live'

const uri = process.env.TEST_MONGO_URL ?? 'mongodb://127.0.0.1:27117/?replicaSet=rs0'
const ORIGIN = 'http://localhost:5180'

const inMemory = (): Files & { kept: Map<string, Buffer> } => {
  const kept = new Map<string, Buffer>()
  return {
    kept,
    uploadTo: async (key) => ({ url: `memory://${key}`, headers: {} }),
    read: async (key) => kept.get(key) ?? null,
    write: async (key, body) => void kept.set(key, body),
    remove: async (keys) => keys.forEach((k) => kept.delete(k)),
    showAt: async (key) => `memory://${key}`,
  }
}

/** One browser: it remembers its cookie, and is a guest until it signs in. */
export type Browser = Awaited<ReturnType<typeof openServer>>['guest']

/**
 * A real server on a real, empty database that is dropped by `close`. Start the database once with
 * `npm run db` in `server/`. `at` moves the clock.
 */
export async function openServer(settings: Partial<Record<keyof Config, string>> = {}) {
  const config = readConfig({ NODE_ENV: 'test', MONGODB_URI: uri, APP_SECRET: 'a'.repeat(40), AUDIT_SECRET: 'b'.repeat(40), CODES: 'screen', SITE_ORIGINS: ORIGIN, ...settings })
  const database = await connect(uri, `test_${randomBytes(5).toString('hex')}`).catch(() => { throw new Error('No test database. Run `npm run db` in server/ first, and leave it running.') })
  await makeIndexes(database)
  let clock: number | null = null
  const events: { to: string[]; event: CommunityEvent }[] = []
  const mails: { to: string; subject: string; text: string }[] = []
  const files = inMemory()
  const log = vi.fn()
  const deps: Deps = { ...database, config, now: () => clock ?? Date.now(), log, files, mail: { send: async (to, subject, text) => void mails.push({ to, subject, text }) }, publish: () => undefined, disconnect: () => undefined }
  const server = createServer(createApp(deps))
  const live = openLive(server, deps)
  deps.publish = (to, event) => { events.push({ to: [to].flat(), event }); live.publish(to, event) }
  deps.disconnect = live.disconnect
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  const browser = (cookie = '') => {
    let jar = cookie
    const call = async <T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: T; headers: Headers }> => {
      const res = await fetch(`${url}/api/v1${path}`, { method, headers: { origin: ORIGIN, 'x-citypulse': '1', ...(body !== undefined && { 'content-type': 'application/json' }), ...(jar && { cookie: jar }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) })
      const set = res.headers.getSetCookie()[0]
      if (set) jar = /=;|Expires=Thu, 01 Jan 1970/.test(set) ? '' : set.split(';')[0]!
      const text = await res.text()
      return { status: res.status, headers: res.headers, body: (text ? JSON.parse(text) : null) as T }
    }
    return { get: <T = any>(p: string) => call<T>('GET', p), post: <T = any>(p: string, b: unknown = {}, h?: Record<string, string>) => call<T>('POST', p, b, h), put: <T = any>(p: string, b: unknown = {}) => call<T>('PUT', p, b), patch: <T = any>(p: string, b: unknown = {}) => call<T>('PATCH', p, b), delete: <T = any>(p: string) => call<T>('DELETE', p), cookie: () => jar }
  }
  /** Skips the sign-in screens. The person has to be in the database. */
  const as = async (kind: 'citizen' | 'staff', subjectId: string) => {
    const token = newToken()
    await deps.on('sessions').insertOne({ _id: hashOf(config.APP_SECRET, 'session', token), kind, subjectId, createdAt: deps.now(), seenAt: deps.now(), expiresAt: new Date(deps.now() + 86_400_000) })
    return browser(`citypulse=${token}`)
  }
  return {
    deps, url, events, mails, files, log, guest: browser(), browser,
    citizen: (id: string) => as('citizen', id),
    staff: (id: string) => as('staff', id),
    at: (time: number | null) => { clock = time },
    close: async () => { await live.close(); await database.db.dropDatabase(); await database.close() },
  }
}
