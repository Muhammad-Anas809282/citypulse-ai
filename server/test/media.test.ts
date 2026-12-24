import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MediaAsset } from '@/domain/types'
import { readConfig } from '../src/core/config'
import type { ReportDoc, StaffDoc } from '../src/core/docs'
import { createFiles } from '../src/modules/files'
import { claimMedia } from '../src/modules/media/claim'
import { photoKey, rawKey } from '../src/modules/media/keys'
import { sweepMedia } from '../src/modules/media/sweep'
import { openServer, type Browser } from './harness'

const HOUR = 3_600_000

let s: Awaited<ReturnType<typeof openServer>>
let folder: string
let ayesha: Browser, bilal: Browser, paused: Browser, official: Browser, moderator: Browser, admin: Browser
let photo: Buffer

const staff = (_id: string, role: StaffDoc['role'], powers: StaffDoc['powers'] = []): StaffDoc => ({ _id, staffNo: _id, name: _id, title: 'T', role, departmentId: role === 'official' ? 'kwsc' : null, zoneId: null, workEmail: `${_id}@x.example`, powers, revokedAt: null })
const person = (_id: string, suspended = false) => ({ _id, name: _id, bio: '', homeArea: 'Lyari', followedAreas: [], interests: [], hideName: false, alerts: { replies: true, statusChanges: true, areaAlerts: true }, onboarded: true, joinedAt: 1, ...(suspended && { suspension: { until: null, reason: 'r', at: 1 } }) })

const picture = (width = 640, height = 480) => sharp({ create: { width, height, channels: 3, background: '#2a7' } })

beforeAll(async () => {
  s = await openServer()
  folder = await mkdtemp(join(tmpdir(), 'citypulse-media-'))
  s.deps.files = createFiles({ ...s.deps.config, FILES_DIR: folder }, s.deps.now)
  await s.deps.on('citizens').insertMany([person('ayesha'), person('bilal'), person('paused', true)])
  await s.deps.on('staff').insertMany([staff('imran', 'official'), staff('mod', 'admin', ['moderation.review']), staff('boss', 'admin', ['people.manage'])])
  const report = (_id: string, visibility: ReportDoc['visibility']) => ({ _id, authorId: 'ayesha', visibility }) as ReportDoc
  await s.deps.on('reports').insertMany([report('KHI-1', 'public'), report('KHI-2', 'held'), report('KHI-3', 'refused')])
  ;[ayesha, bilal, paused] = await Promise.all([s.citizen('ayesha'), s.citizen('bilal'), s.citizen('paused')])
  ;[official, moderator, admin] = await Promise.all([s.staff('imran'), s.staff('mod'), s.staff('boss')])
  photo = await picture().jpeg().toBuffer()
})
beforeEach(() => s.deps.on('limits').deleteMany({}))
afterAll(async () => {
  s?.at(null)
  await s?.close()
  if (folder) await rm(folder, { recursive: true, force: true })
})

/** What the store holds now, as `raw/id` and `photos/id.jpg`. */
const stored = async () => (await readdir(folder, { recursive: true })).map((f) => f.replaceAll('\\', '/')).filter((f) => f.includes('/')).sort()

const put = (browser: Browser, upload: { url: string; headers: Record<string, string> }, body: Buffer) =>
  fetch(`${s.url}${upload.url}`, { method: 'PUT', headers: { ...upload.headers, origin: 'http://localhost:5180', cookie: browser.cookie() }, body: new Uint8Array(body) })

async function send(browser: Browser, body: Buffer, type = 'image/jpeg') {
  const asked = await browser.post('/media', { type, bytes: body.length })
  expect(asked.status).toBe(201)
  expect((await put(browser, asked.body.upload, body)).status).toBe(204)
  const id: string = asked.body.id
  return { id, done: await browser.post(`/media/${id}/finish`) }
}
const ready = async (browser = ayesha) => {
  const { id, done } = await send(browser, photo)
  expect(done.status).toBe(200)
  return id
}

const file = async (browser: Browser, id: string, size = 'large') => {
  const res = await fetch(`${s.url}/api/v1/media/${id}/file?size=${size}`, { headers: { cookie: browser.cookie() } })
  return { status: res.status, cache: res.headers.get('cache-control'), body: Buffer.from(await res.arrayBuffer()) }
}

const asset = (fileKey: string, more: object = {}) => ({ id: 'x', source: 'upload', kind: 'image', fileKey, alt: 'sent by the browser', ...more }) as MediaAsset
const claim = (ids: string[], reportId = 'KHI-1', owner: { id: string; kind: 'citizen' | 'staff' } = { id: 'ayesha', kind: 'citizen' }) =>
  s.deps.together((session) => claimMedia(s.deps, session, owner, ids.map((id) => asset(id)), reportId, 3))

describe('a photo', () => {
  it('is redrawn: upright, smaller, and without the place or the camera', async () => {
    const original = await picture(2400, 1200)
      .withExif({ IFD0: { Make: 'SecretCam', Model: 'Model-77' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '24/1 51/1 36/1', GPSLongitudeRef: 'E', GPSLongitude: '67/1 0/1 36/1' } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer()
    // The test means nothing unless the original really carries them.
    expect(original.includes('SecretCam')).toBe(true)
    expect((await sharp(original).metadata()).orientation).toBe(6)

    const { id, done } = await send(ayesha, original)
    expect(done.body).toEqual({ id, width: 800, height: 1600 })
    for (const [size, height] of [['large', 1600], ['small', 480]] as const) {
      const got = await file(ayesha, id, size)
      const meta = await sharp(got.body).metadata()
      expect([got.status, meta.format, meta.height, meta.exif, meta.xmp, meta.iptc, meta.orientation]).toEqual([200, 'jpeg', height, undefined, undefined, undefined, undefined])
      expect(got.body.includes('SecretCam') || got.body.includes('Model-77')).toBe(false)
    }
    // The original is gone.
    expect((await stored()).filter((f) => f.includes(id))).toEqual([`photos/${id}-s.jpg`, `photos/${id}.jpg`])
    // Asking again changes nothing.
    expect((await ayesha.post(`/media/${id}/finish`)).body).toEqual(done.body)
  })

  it('may be a PNG or WebP, and comes back as JPEG', async () => {
    for (const [type, body] of [['image/png', await picture().png().toBuffer()], ['image/webp', await picture().webp().toBuffer()]] as const) {
      const { id, done } = await send(ayesha, body, type)
      expect(done.status).toBe(200)
      expect((await sharp((await file(ayesha, id)).body).metadata()).format).toBe('jpeg')
    }
  })

  it('is refused when it is not one, however it is named', async () => {
    const whole = await picture(1200, 900).jpeg().toBuffer()
    const png = await picture(1200, 900).png().toBuffer()
    const bad: [string, Buffer][] = [
      ['text', Buffer.from('just words in a file named photo.jpg')],
      ['svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>')],
      ['html', Buffer.from('<!doctype html><script>alert(1)</script>')],
      ['gif', await picture(10, 10).gif().toBuffer()],
      ['cut JPEG', whole.subarray(0, Math.floor(whole.length / 2))],
      ['cut PNG', png.subarray(0, Math.floor(png.length / 2))],
      ['huge', await picture(7000, 6000).jpeg().toBuffer()],
    ]
    for (const [what, body] of bad) {
      const { id, done } = await send(ayesha, body)
      expect([what, done.status, done.body.code]).toEqual([what, 400, 'invalid'])
      expect((await s.deps.on('media').findOne({ _id: id }))!.state).toBe('refused')
      expect((await stored()).filter((f) => f.includes(id))).toEqual([])
      expect((await file(ayesha, id)).status).toBe(404)
      await expect(claim([id])).rejects.toThrow('no longer there')
    }
  })

  it('is only taken from someone who may add one, within the limits', async () => {
    const ask = (browser: Browser, type = 'image/jpeg', bytes = 100) => browser.post('/media', { type, bytes })
    expect((await ask(s.guest)).status).toBe(401)
    expect((await ask(paused)).status).toBe(403)
    expect((await ask(admin)).status).toBe(403)
    expect((await ask(official)).status).toBe(201)
    expect((await ask(ayesha, 'video/mp4')).body.message).toBe('Videos cannot be added yet. Add a photo instead.')
    expect((await ask(ayesha, 'image/svg+xml')).status).toBe(400)
    expect((await ask(ayesha, 'image/jpeg', 16 * 1_048_576)).status).toBe(400)
    expect((await ayesha.post('/media', { type: 'image/jpeg', bytes: 5, key: '../../x' })).status).toBe(400)
    for (let i = 0; i < 20; i++) expect((await ask(bilal)).status).toBe(201)
    expect((await ask(bilal)).status).toBe(429)
  })

  it('is asked for once, however often the request is sent', async () => {
    const body = { type: 'image/jpeg', bytes: photo.length }
    const [a, b] = [await ayesha.post('/media', body, { 'idempotency-key': 'one' }), await ayesha.post('/media', body, { 'idempotency-key': 'one' })]
    expect(b.body.id).toBe(a.body.id)
  })

  it('has an upload address that works once, for five minutes, for that size and type', async () => {
    const ask = async () => (await ayesha.post('/media', { type: 'image/jpeg', bytes: photo.length })).body
    const first = await ask()
    expect((await put(ayesha, first.upload, photo)).status).toBe(204)
    expect((await put(ayesha, first.upload, photo)).status).toBe(403)
    const second = await ask()
    expect((await put(ayesha, second.upload, Buffer.concat([photo, photo]))).status).toBe(400)
    const third = await ask()
    expect((await put(ayesha, { ...third.upload, headers: { ...third.upload.headers, 'Content-Type': 'image/png' } }, photo)).status).toBe(400)
    const forged = await ask()
    const [payload, seal] = forged.upload.url.split('token=')[1].split('.')
    const other = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url').toString()), key: '../escaped' })).toString('base64url')
    expect((await put(ayesha, { ...forged.upload, url: `/api/v1/media/upload?token=${other}.${seal}` }, photo)).status).toBe(403)
    const late = await ask()
    s.at(Date.now() + 6 * 60_000)
    expect((await put(ayesha, late.upload, photo)).status).toBe(403)
    s.at(null)
    expect((await ayesha.post(`/media/${late.id}/finish`)).status).toBe(409)
  })
})

describe('somebody else’s upload', () => {
  it('cannot be finished, seen, used or removed', async () => {
    const asked = (await ayesha.post('/media', { type: 'image/jpeg', bytes: photo.length })).body
    await put(ayesha, asked.upload, photo)
    expect((await bilal.post(`/media/${asked.id}/finish`)).status).toBe(404)
    expect((await ayesha.post(`/media/${asked.id}/finish`)).status).toBe(200)
    for (const browser of [bilal, s.guest, official, moderator]) expect((await file(browser, asked.id)).status).toBe(404)
    expect((await file(ayesha, asked.id)).status).toBe(200)
    expect((await bilal.delete(`/media/${asked.id}`)).status).toBe(404)
    await expect(claim([asked.id], 'KHI-1', { id: 'bilal', kind: 'citizen' })).rejects.toThrow('no longer there')
    // The same id in the other kind of account is someone else too.
    await expect(claim([asked.id], 'KHI-1', { id: 'ayesha', kind: 'staff' })).rejects.toThrow('no longer there')
    expect((await stored()).filter((f) => f.includes(asked.id))).toHaveLength(2)
  })

  it('can be removed by its owner while unused, and then is gone', async () => {
    const id = await ready()
    expect((await ayesha.delete(`/media/${id}`)).status).toBe(204)
    expect((await ayesha.delete(`/media/${id}`)).status).toBe(204)
    expect((await file(ayesha, id)).status).toBe(404)
    expect((await stored()).filter((f) => f.includes(id))).toEqual([])
    await expect(claim([id])).rejects.toThrow('no longer there')
  })
})

describe('a photo in a report', () => {
  it('is clean, and is the server’s own description of it', async () => {
    const id = await ready()
    const [media] = await s.deps.together((session) => claimMedia(s.deps, session, { id: 'ayesha', kind: 'citizen' }, [asset(id, { alt: 'Call 03001234567', quality: { dark: true, blurry: 'yes', note: 'x' }, extra: 1 })], 'KHI-1', 3))
    expect(media).toEqual({ id, source: 'upload', kind: 'image', fileKey: id, alt: 'Photo 1 added by the person reporting', quality: { dark: true, blurry: false } })
    expect(await s.deps.on('media').findOne({ _id: id })).toMatchObject({ reportId: 'KHI-1' })
    expect(await ayesha.delete(`/media/${id}`)).toMatchObject({ status: 409 })
    expect(await file(s.guest, id)).toMatchObject({ status: 200, cache: 'private, max-age=240' })
  })

  it('is seen only by the author and a moderator while the report is held or refused', async () => {
    for (const reportId of ['KHI-2', 'KHI-3']) {
      const id = await ready()
      await claim([id], reportId)
      for (const browser of [s.guest, bilal, official, admin]) expect((await file(browser, id)).status).toBe(404)
      for (const browser of [ayesha, moderator]) expect(await file(browser, id)).toMatchObject({ status: 200, cache: 'no-store' })
    }
  })

  it('can be the proof of an official', async () => {
    const { id } = await send(official, photo)
    const [media] = await claim([id], 'KHI-1', { id: 'imran', kind: 'staff' })
    expect(media!.alt).toBe('Photo 1 added by the department')
    expect((await file(s.guest, id)).status).toBe(200)
  })

  it('cannot be used twice, also at the same moment', async () => {
    const id = await ready()
    const both = await Promise.allSettled([claim([id], 'KHI-1'), claim([id], 'KHI-2')])
    expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    await expect(claim([id])).rejects.toThrow('no longer there')
    const other = await ready()
    await expect(claim([other, other])).rejects.toThrow('no longer there')
    // What failed gave the photo back.
    await expect(claim([other])).resolves.toHaveLength(1)
  })

  it('is given back when the report is not saved', async () => {
    const id = await ready()
    await expect(s.deps.together(async (session) => {
      await claimMedia(s.deps, session, { id: 'ayesha', kind: 'citizen' }, [asset(id)], 'KHI-1', 3)
      throw new Error('not saved')
    })).rejects.toThrow('not saved')
    expect((await s.deps.on('media').findOne({ _id: id }))!.reportId).toBeNull()
  })

  it('must be a finished photo of one’s own, and not too many', async () => {
    const pending = (await ayesha.post('/media', { type: 'image/jpeg', bytes: 10 })).body.id
    await expect(claim([pending])).rejects.toThrow('no longer there')
    const run = (media: unknown[], max = 3) => s.deps.together((session) => claimMedia(s.deps, session, { id: 'ayesha', kind: 'citizen' }, media as MediaAsset[], 'KHI-1', max))
    await expect(run([{ id: 'd', kind: 'image', alt: '', scene: 'manhole', light: 'day', seed: 1 }])).rejects.toThrow('your own photos')
    await expect(run([asset(pending, { kind: 'video' })])).rejects.toThrow('your own photos')
    await expect(run([asset(pending, { fileKey: { $ne: null } })])).rejects.toThrow('your own photos')
    await expect(run([asset('a'), asset('b')], 1)).rejects.toThrow('up to 1')
  })
})

describe('forgotten uploads', () => {
  it('lose their files and rows after a day, and used ones stay', async () => {
    await s.deps.on('media').deleteMany({})
    await rm(join(folder, 'raw'), { recursive: true, force: true })
    await rm(join(folder, 'photos'), { recursive: true, force: true })
    s.at(Date.now() - 25 * HOUR)
    const [unused, used, removed] = [await ready(), await ready(), await ready()]
    await ayesha.delete(`/media/${removed}`)
    const unfinished = (await ayesha.post('/media', { type: 'image/jpeg', bytes: photo.length })).body
    await put(ayesha, unfinished.upload, photo)
    s.at(null)
    await claim([used])
    const fresh = await ready()
    // MongoDB is never left to forget a row while its files are there.
    expect(await s.deps.on('media').countDocuments({ expiresAt: { $exists: true } })).toBe(0)

    expect(await sweepMedia(s.deps)).toBe(3)
    expect((await s.deps.on('media').find().toArray()).map((m) => m._id).sort()).toEqual([used, fresh].sort())
    expect(await stored()).toEqual([used, fresh].flatMap((id) => [`photos/${id}-s.jpg`, `photos/${id}.jpg`]).sort())
    expect(await s.deps.on('media').countDocuments({ _id: unused })).toBe(0)
    expect(await sweepMedia(s.deps)).toBe(0)
  })

  it('include a second original that arrives behind a photo already in use', async () => {
    const id = await ready()
    await claim([id])
    // A storage service would let the same upload address be used again for its five minutes.
    await s.deps.files.write(rawKey(id), photo, 'image/jpeg')
    await sweepMedia(s.deps)
    expect(await stored()).toContain(`raw/${id}`)
    s.at(Date.now() + 2 * HOUR)
    await sweepMedia(s.deps)
    s.at(null)
    expect(await stored()).not.toContain(`raw/${id}`)
    expect(await stored()).toContain(photoKey(id, 'large'))
    expect((await s.deps.on('media').findOne({ _id: id }))).not.toHaveProperty('raw')
  })
})

describe('tricks with names', () => {
  it('go nowhere', async () => {
    const before = await stored()
    for (const id of ['..%2F..%2Fpackage.json', '%2e%2e%2f%2e%2e', 'raw%2Fx', '..', 'KHI-1']) {
      expect((await ayesha.get(`/media/${id}/file`)).status).toBe(404)
      expect((await ayesha.post(`/media/${id}/finish`)).status).toBe(404)
      expect((await ayesha.delete(`/media/${id}`)).status).toBe(404)
    }
    for (const key of ['../x', 'raw/../../x', '/etc/passwd', 'C:\\x', 'raw\\..\\x', '.env', 'raw/.hidden']) {
      await expect(async () => s.deps.files.read(key)).rejects.toThrow('Not a file name')
      await expect(async () => s.deps.files.write(key, photo, 'image/jpeg')).rejects.toThrow('Not a file name')
    }
    expect((await ayesha.get(`/media/${await ready()}/file?size=../../x`)).status).toBe(400)
    expect((await stored()).filter((f) => !before.includes(f))).toHaveLength(2)
  })
})

describe('R2', () => {
  it('signs the size and type into a five minute address, with no checksum of nothing', async () => {
    const config = readConfig({ MONGODB_URI: 'x', APP_SECRET: 'a'.repeat(40), AUDIT_SECRET: 'b'.repeat(40), R2_ENDPOINT: 'https://account.r2.cloudflarestorage.com', R2_BUCKET: 'photos-test', R2_ACCESS_KEY_ID: 'test-id', R2_SECRET_ACCESS_KEY: 'test-secret' })
    const files = createFiles(config)
    const { url, headers } = await files.uploadTo('raw/abc', 1234, 'image/jpeg')
    const to = new URL(url)
    expect([to.host, to.pathname]).toEqual(['account.r2.cloudflarestorage.com', '/photos-test/raw/abc'])
    expect([to.searchParams.get('X-Amz-Expires'), to.searchParams.get('X-Amz-SignedHeaders')]).toEqual(['300', 'content-length;content-type;host'])
    expect(url).not.toMatch(/checksum|crc32/i)
    expect(url).not.toContain('test-secret')
    expect(headers).toEqual({ 'Content-Type': 'image/jpeg' })
    const shown = new URL(await files.showAt('photos/abc.jpg'))
    expect([shown.pathname, shown.searchParams.get('X-Amz-Expires')]).toEqual(['/photos-test/photos/abc.jpg', '300'])
    await expect(files.uploadTo('../abc', 1, 'image/jpeg')).rejects.toThrow('Not a file name')
  })
})

describe('the website in a live build', () => {
  it('sends a photo, shows it by its address and removes it, and says what a person can do', async () => {
    const real = globalThis.fetch
    let cookie = ayesha.cookie()
    const sent = vi.fn((input: string, init: RequestInit = {}) =>
      real(input.startsWith('/') ? `${s.url}${input}` : input, { ...init, headers: { ...(init.headers as Record<string, string>), origin: 'http://localhost:5180', cookie } }))
    vi.stubEnv('VITE_DATA_MODE', 'live')
    try {
      const { mediaStorage } = await import('@/data/mediaStore')
      const { toMedia } = await import('@/components/report/useAddFiles')
      vi.stubGlobal('fetch', sent)
      const blob = new Blob([new Uint8Array(photo)], { type: 'image/jpeg' })
      const key = await mediaStorage.save(blob)
      expect(await mediaStorage.addressOf(key, 'small')).toBe(`/api/v1/media/${key}/file?size=small`)
      expect((await mediaStorage.read(key))!.size).toBeGreaterThan(0)
      await mediaStorage.remove([key])
      expect(await mediaStorage.read(key)).toBeNull()

      sent.mockClear()
      await expect(toMedia(new File(['x'], 'clip.mp4', { type: 'video/mp4' }), 1, 'x')).rejects.toThrow('Videos cannot be added yet')
      expect(sent).not.toHaveBeenCalled()

      await expect(mediaStorage.save(new Blob(['not a photo'], { type: 'image/jpeg' }))).rejects.toMatchObject({ name: 'Error', message: 'That file is not a photo we can use. Add a JPG, PNG or WebP photo.' })
      cookie = ''
      await expect(mediaStorage.save(blob)).rejects.toThrow('Sign in first, then add your photo.')
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
    }
  })
})
