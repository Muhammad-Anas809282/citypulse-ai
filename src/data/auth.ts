import { DEMO_CITIZEN_ID } from './community'
import { departments } from './karachi'
import type { Official } from '@/domain/operations'
import type { Role } from '@/domain/types'
import { askWhoIsHere, liveAuth, liveStaffAuth } from './live/account'
import { admins } from './platform'
import { officials } from './staff'

/**
 * Simulated phone sign-in. No SMS is sent, no password exists, and numbers stay in this
 * browser. A live build implements the same calls with an email address and a session on the server.
 */
export interface AuthService {
  /** `demoCode` is empty when the code was really sent. */
  requestCode(phone: string): Promise<{ demoCode: string }>
  /** `accountId` is null when the number is new and still needs a name. */
  verifyCode(phone: string, code: string): Promise<{ ok: false } | { ok: true; accountId: string | null }>
  register(phone: string, accountId: string): Promise<void>
  /** Ends the session where it is kept, not only on this screen. */
  signOut(): Promise<void>
  forgetLocalAccounts(): void
}

const KEY = 'citypulse.accounts'
export const DEMO_PHONE = '03000000001'

export const normalisePhone = (input: string) => input.replace(/[\s-]/g, '').replace(/^(?:\+?92)(?=3)/, '0')
export const isMobile = (input: string) => /^03\d{9}$/.test(normalisePhone(input))
export const formatPhone = (input: string) => normalisePhone(input).replace(/^(\d{4})(\d{7})$/, '$1 $2')

const readAccounts = (): Record<string, string> => {
  try {
    return { [DEMO_PHONE]: DEMO_CITIZEN_ID, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return { [DEMO_PHONE]: DEMO_CITIZEN_ID }
  }
}

const codes = new Map<string, string>()
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const demoAuth: AuthService = {
  async requestCode(phone) {
    await pause(500)
    const demoCode = String(Math.floor(100_000 + Math.random() * 900_000))
    codes.set(normalisePhone(phone), demoCode)
    return { demoCode }
  },
  async verifyCode(phone, code) {
    await pause(450)
    const key = normalisePhone(phone)
    if (codes.get(key) !== code.trim()) return { ok: false }
    codes.delete(key)
    return { ok: true, accountId: readAccounts()[key] ?? null }
  },
  async register(phone, accountId) {
    localStorage.setItem(KEY, JSON.stringify({ ...readAccounts(), [normalisePhone(phone)]: accountId }))
  },
  signOut: async () => undefined,
  forgetLocalAccounts: () => localStorage.removeItem(KEY),
}
export const auth: AuthService = import.meta.env.VITE_DATA_MODE === 'live' ? liveAuth : demoAuth

/** An address a person could have typed. Only the letter with the code shows whether it is theirs. */
export const isEmail = (input: string) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(input.trim())

/** Who this browser is signed in as, in the words of the session store. */
export interface WhoIsHere {
  role: Role
  accountId: string | null
  officialId: string | null
  adminId: string | null
  staffSince: number
}
/** Live builds only. The demo keeps its session in the browser. */
export const whoIsHere: () => Promise<WhoIsHere> = askWhoIsHere

/* ---------- Department staff ---------- */

/** Wrong codes allowed before a new one is needed. */
const TRIES = 3
const CODE_LIFE = 5 * 60_000

/** `next` asks an administrator for their phone: its code, or to set it up first. `left` counts the tries that remain. At zero, or once it is too old, the code is dead. */
export type StaffVerified = { ok: true; officialId: string } | { ok: true; adminId: string } | { ok: true; next: 'totp' | 'enrol' } | { ok: false; left: number }

/**
 * Simulated staff sign-in. Nobody can join from here: an administrator adds staff, so an unknown
 * number is refused. A live build asks administrators for an authenticator app as well.
 */
export interface StaffAuthService {
  requestCode(staffNo: string): Promise<{ ok: false; revoked?: true } | { ok: true; demoCode: string; sentTo: string }>
  verifyCode(staffNo: string, code: string): Promise<StaffVerified>
  /** A new key for an authenticator app. Live builds only, like the next one. */
  startPhone?(): Promise<{ secret: string; link: string }>
  /** `first`: the code that proves the app was set up. */
  verifyPhone?(code: string, first: boolean): Promise<StaffVerified>
  signOut(): Promise<void>
}

/** "kwsc 1042" and "KWSC-1042" are the same card. */
export const normaliseStaffNo = (input: string) => input.trim().toUpperCase().replace(/[\s–_-]+/g, '-').replace(/^([A-Z]+)(\d)/, '$1-$2')
export const isStaffNo = (input: string) => /^[A-Z]{2,6}-\d{4}$/.test(normaliseStaffNo(input))

/** Staff that administrators let in or shut out. The directory store keeps this current; a server would look it up. */
let access: { added: Official[]; revoked: string[] } = { added: [], revoked: [] }
export const setStaffAccess = (next: typeof access) => {
  access = next
}
const findStaff = (staffNo: string) => {
  const admin = admins.find((a) => a.staffNo === staffNo)
  const official = [...officials, ...access.added].find((o) => o.staffNo === staffNo)
  return admin ? { admin } : official ? { official, revoked: access.revoked.includes(official.id) } : null
}

const staffCodes = new Map<string, { code: string; left: number; until: number }>()

const demoStaffAuth: StaffAuthService = {
  async requestCode(staffNo) {
    await pause(500)
    const key = normaliseStaffNo(staffNo)
    const person = findStaff(key)
    if (!person) return { ok: false }
    if (person.revoked) return { ok: false, revoked: true }
    const demoCode = String(Math.floor(100_000 + Math.random() * 900_000))
    staffCodes.set(key, { code: demoCode, left: TRIES, until: Date.now() + CODE_LIFE })
    const office = person.official ? (departments.find((d) => d.id === person.official.departmentId)?.shortName ?? person.official.departmentId).toLowerCase().replace(/[^a-z]+/g, '') : 'citypulse'
    return { ok: true, demoCode, sentTo: `${(person.official ?? person.admin).name[0]!.toLowerCase()}•••••@${office}.example` }
  },
  async verifyCode(staffNo, code) {
    await pause(450)
    const key = normaliseStaffNo(staffNo)
    const sent = staffCodes.get(key)
    if (!sent || sent.until < Date.now()) return { ok: false, left: 0 }
    if (sent.code !== code.trim()) {
      sent.left--
      if (!sent.left) staffCodes.delete(key)
      return { ok: false, left: sent.left }
    }
    staffCodes.delete(key)
    const person = findStaff(key)
    if (!person || person.revoked) return { ok: false, left: 0 }
    return person.admin ? { ok: true, adminId: person.admin.id } : { ok: true, officialId: person.official.id }
  },
  signOut: async () => undefined,
}
export const staffAuth: StaffAuthService = import.meta.env.VITE_DATA_MODE === 'live' ? liveStaffAuth : demoStaffAuth
