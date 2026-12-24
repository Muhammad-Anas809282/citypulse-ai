import type { AuthService, StaffAuthService, StaffVerified, WhoIsHere } from '../auth'
import { http, ServerRefusal } from './http'
import { hear } from './socket'

/** Signing in and out, answered by the server. The session itself is a cookie that no script can read. */

/** What someone has proved so far, for the next step only. It never leaves this page's memory. */
export const passes = { join: '', staff: '' }

const triesLeft = (error: unknown): number | null => (error instanceof ServerRefusal && error.code === 'wrong_code' ? Number(error.fields?.left ?? 0) : null)

/** The app hears that nobody is here any more, and loads what a guest may see. */
const leave = async () => {
  await http.post('/auth/sign-out')
  hear({ type: 'access-ended' })
}

export const liveAuth: AuthService = {
  // Only a developer's server returns the code.
  requestCode: async (email) => ({ demoCode: '', ...(await http.post<{ demoCode?: string }>('/auth/codes', { email: email.trim() })) }),
  verifyCode: async (email, code) => {
    try {
      const { accountId, proof = '' } = await http.post<{ accountId: string | null; proof?: string }>('/auth/verify', { email: email.trim(), code: code.trim() })
      passes.join = proof
      return { ok: true, accountId }
    } catch (error) {
      if (triesLeft(error) !== null) return { ok: false }
      throw error
    }
  },
  // The server tied the address to the account when it made it.
  register: async () => undefined,
  signOut: leave,
  forgetLocalAccounts: () => undefined,
}

type StaffAnswer = { officialId: string } | { adminId: string } | { next: 'totp' | 'enrol'; pass: string }
async function staffStep(path: string, body: object): Promise<StaffVerified> {
  try {
    const answer = await http.post<StaffAnswer>(path, body)
    if (!('next' in answer)) return { ok: true, ...answer }
    passes.staff = answer.pass
    return { ok: true, next: answer.next }
  } catch (error) {
    const left = triesLeft(error)
    if (left !== null) return { ok: false, left }
    throw error
  }
}

export const liveStaffAuth: StaffAuthService = {
  requestCode: async (staffNo) => {
    try {
      return { ok: true, demoCode: '', ...(await http.post<{ demoCode?: string; sentTo: string }>('/auth/staff/codes', { staffNo })) }
    } catch (error) {
      if (error instanceof ServerRefusal && error.code === 'unknown_staff') return { ok: false }
      if (error instanceof ServerRefusal && error.code === 'revoked') return { ok: false, revoked: true }
      throw error
    }
  },
  verifyCode: (staffNo, code) => staffStep('/auth/staff/verify', { staffNo, code: code.trim() }),
  startPhone: async () => {
    const { secret, link, pass } = await http.post<{ secret: string; link: string; pass: string }>('/auth/staff/totp/start', { pass: passes.staff })
    passes.staff = pass
    return { secret, link }
  },
  verifyPhone: (code, first) => staffStep(first ? '/auth/staff/totp/confirm' : '/auth/staff/totp', { pass: passes.staff, code: code.trim() }),
  signOut: leave,
}

export const askWhoIsHere = () => http.get<WhoIsHere>('/auth/me')
