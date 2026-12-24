import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import type { Config } from '../core/config'
import { hashOf, newToken, same } from '../core/crypto'
import type { Files } from '../core/deps'

/** How long an address to send or show a file stays good. */
export const ADDRESS_SECONDS = 300

/** Only names the server itself makes. No part can start with a dot, so nothing climbs out of the folder or the bucket. */
const KEY = /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+(?:\.[A-Za-z0-9]+)?$/
const ours = (key: string) => {
  if (!KEY.test(key)) throw new Error('Not a file name of ours')
  return key
}

export type UploadSlot = { key: string; bytes: number; type: string }
/** The development store. Its upload address is a route of this server, so the route has to ask it what was allowed. */
export type FolderFiles = Files & {
  /** Spends an upload address: once, within five minutes. Null when it is forged, old or used. */
  admit: (token: string) => UploadSlot | null
}
export const isFolder = (files: Files): files is FolderFiles => 'admit' in files

function inFolder(config: Config, now: () => number): FolderFiles {
  const root = resolve(config.FILES_DIR)
  const at = (key: string) => join(root, ours(key))
  const sign = (payload: string) => hashOf(config.APP_SECRET, 'upload', payload)
  /** Addresses already used, until they would have run out anyway. A restart forgets them, which only development can afford. */
  const used = new Map<string, number>()
  return {
    uploadTo: async (key, bytes, type) => {
      const payload = Buffer.from(JSON.stringify({ key: ours(key), bytes, type, until: now() + ADDRESS_SECONDS * 1000, once: newToken() })).toString('base64url')
      // Our own route refuses a change without this header, unlike a storage service.
      return { url: `/api/v1/media/upload?token=${payload}.${sign(payload)}`, headers: { 'Content-Type': type, 'X-CityPulse': '1' } }
    },
    admit: (token) => {
      const [payload = '', seal = ''] = token.split('.')
      if (!same(seal, sign(payload))) return null
      const { key, bytes, type, until, once } = JSON.parse(Buffer.from(payload, 'base64url').toString()) as UploadSlot & { until: number; once: string }
      for (const [old, end] of used) if (end <= now()) used.delete(old)
      if (until <= now() || used.has(once)) return null
      used.set(once, until)
      return { key, bytes, type }
    },
    read: (key) => readFile(at(key)).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null
      throw error
    }),
    write: async (key, body) => {
      await mkdir(dirname(at(key)), { recursive: true })
      await writeFile(at(key), body)
    },
    remove: async (keys) => void (await Promise.all(keys.map((key) => rm(at(key), { force: true })))),
    // A folder has no addresses of its own. The file route of this server streams it, and decides who may see it.
    showAt: async (key) => {
      const [, id, small] = /^photos\/([0-9a-f-]+?)(-s)?\.jpg$/.exec(ours(key)) ?? []
      if (!id) throw new Error('Only photos can be shown')
      return `/api/v1/media/${id}/file?size=${small ? 'small' : 'large'}`
    },
  }
}

function inR2(endpoint: string, Bucket: string, accessKeyId: string, secretAccessKey: string): Files {
  const client = new S3Client({
    region: 'auto',
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
    // Newer SDKs add a checksum to every upload. In a signed address it would be the checksum of nothing,
    // so the browser's real photo would be refused.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  })
  return {
    uploadTo: async (key, bytes, type) => ({
      // The size and type are part of the signature, so nothing bigger or different fits through. The browser sets the size itself.
      url: await getSignedUrl(client, new PutObjectCommand({ Bucket, Key: ours(key), ContentType: type, ContentLength: bytes }), { expiresIn: ADDRESS_SECONDS, signableHeaders: new Set(['content-type', 'content-length']) }),
      headers: { 'Content-Type': type },
    }),
    read: async (key) => {
      try {
        const { Body } = await client.send(new GetObjectCommand({ Bucket, Key: ours(key) }))
        return Body ? Buffer.from(await Body.transformToByteArray()) : null
      } catch (error) {
        if ((error as Error).name === 'NoSuchKey') return null
        throw error
      }
    },
    write: async (key, body, type) => void (await client.send(new PutObjectCommand({ Bucket, Key: ours(key), Body: body, ContentType: type }))),
    remove: async (keys) => void (await Promise.all(keys.map((key) => client.send(new DeleteObjectCommand({ Bucket, Key: ours(key) }))))),
    showAt: (key) => getSignedUrl(client, new GetObjectCommand({ Bucket, Key: ours(key) }), { expiresIn: ADDRESS_SECONDS }),
  }
}

/**
 * Keeps photos: Cloudflare R2 when its settings are there, otherwise a folder while developing.
 * R2 needs a CORS rule on the bucket that lets the site PUT with a Content-Type header.
 */
export function createFiles(config: Config, now: () => number = Date.now): Files {
  const { R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = config
  return R2_ENDPOINT && R2_BUCKET && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY
    ? inR2(R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY)
    : inFolder(config, now)
}
