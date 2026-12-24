import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'

/** Every use of the secret has a key of its own, so what leaks from one says nothing about another. */
const keyFor = (secret: string, use: string) => Buffer.from(hkdfSync('sha256', secret, '', `citypulse:${use}`, 32))

export const newToken = () => randomBytes(32).toString('base64url')
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0')
export const hashOf = (secret: string, use: string, value: string) => createHmac('sha256', keyFor(secret, use)).update(value).digest('base64url')
export const same = (a: string, b: string) => {
  const [x, y] = [Buffer.from(a), Buffer.from(b)]
  return x.length === y.length && timingSafeEqual(x, y)
}

export function lock(secret: string, use: string, text: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyFor(secret, use), iv)
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString('base64url')).join('.')
}
export function unlock(secret: string, use: string, locked: string): string {
  const [iv, tag, body] = locked.split('.').map((p) => Buffer.from(p, 'base64url'))
  const decipher = createDecipheriv('aes-256-gcm', keyFor(secret, use), iv!)
  decipher.setAuthTag(tag!)
  return Buffer.concat([decipher.update(body!), decipher.final()]).toString('utf8')
}
