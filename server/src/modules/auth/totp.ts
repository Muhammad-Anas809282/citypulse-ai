import { createHmac, randomBytes } from 'node:crypto'
import { same } from '../../core/crypto'

/** Codes from an authenticator app: RFC 6238 with SHA-1, 30 seconds and 6 digits, which every app understands. */

const STEP = 30_000
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function toBase32(bytes: Buffer): string {
  let [bits, value, text] = [0, 0, '']
  for (const byte of bytes) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      bits -= 5
      text += LETTERS[(value >>> bits) & 31]
    }
    value &= (1 << bits) - 1
  }
  return bits ? text + LETTERS[(value << (5 - bits)) & 31] : text
}
export function fromBase32(text: string): Buffer {
  let [bits, value] = [0, 0]
  const bytes: number[] = []
  for (const letter of text) {
    value = (value << 5) | LETTERS.indexOf(letter)
    bits += 5
    if (bits < 8) continue
    bits -= 8
    bytes.push((value >>> bits) & 255)
    value &= (1 << bits) - 1
  }
  return Buffer.from(bytes)
}

export const newSecret = () => toBase32(randomBytes(20))

export function totpAt(secret: string, step: number, digits = 6): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const mac = createHmac('sha1', fromBase32(secret)).update(counter).digest()
  const from = mac.at(-1)! & 15
  return String((mac.readUInt32BE(from) & 0x7fffffff) % 10 ** digits).padStart(digits, '0')
}

/** Which step a code belongs to: now, or one either side for a phone whose clock is a little off. Null when none. */
export function stepOf(secret: string, code: string, now: number): number | null {
  const step = Math.floor(now / STEP)
  // All three are always worked out, so the time it takes says nothing.
  return [step, step - 1, step + 1].filter((s) => same(totpAt(secret, s), code))[0] ?? null
}

/** What an authenticator app reads, as a link or from a picture. */
export const totpLink = (secret: string, staffNo: string) => `otpauth://totp/${encodeURIComponent(`CityPulse AI:${staffNo}`)}?secret=${secret}&issuer=${encodeURIComponent('CityPulse AI')}`
