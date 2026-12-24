import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { auth, staffAuth } from '@/data/auth'
import type { Role } from '@/domain/types'
import { isLive } from '@/lib/mode'
import { usePlatform } from './platform'
import { toast } from './toast'

/** A staff session ends by itself, so a shared desk is never left open overnight. Administrators set how long it lasts. */
export const staffSession = () => usePlatform.getState().settings.staffHours * 3_600_000

/**
 * Simulated session. Citizens sign in with a phone number, department staff and administrators with a staff number.
 * In a live build the server decides who is here, and `live.ts` asks it. One browser then has one person at a time.
 */
interface SessionState {
  role: Role
  /** The signed-in citizen, or null when browsing as a guest. */
  accountId: string | null
  /** True once someone chose to look around without signing in. */
  guest: boolean
  /** The signed-in department official, kept apart from the citizen account in the same browser. */
  officialId: string | null
  /** The signed-in administrator. */
  adminId: string | null
  /** When the staff or administrator session began. */
  staffSince: number
  setRole: (role: Role) => void
  signIn: (accountId: string) => void
  signOut: () => void
  browseAsGuest: () => void
  signInStaff: (officialId: string) => void
  signInAdmin: (adminId: string) => void
  /** Leaves the desk of the current role. Another desk open in the same browser stays open. */
  signOutStaff: () => void
}

/** The screen lets go at once. If the session could not be ended where it is kept, the person has to know. */
const endSession = (end: () => Promise<void>) => {
  end().catch(() => toast.error('You may still be signed in', 'We could not reach the platform. Check your connection.', { label: 'Try again', onClick: () => endSession(end) }))
}

const known: Role[] = ['citizen', 'official', 'admin']

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      role: 'citizen',
      accountId: null,
      guest: false,
      officialId: null,
      adminId: null,
      staffSince: 0,
      setRole: (role) => set({ role }),
      signIn: (accountId) => set({ role: 'citizen', accountId, guest: false, ...(isLive && { officialId: null, adminId: null }) }),
      signOut: () => {
        set({ accountId: null, guest: false })
        endSession(auth.signOut)
      },
      browseAsGuest: () => set({ role: 'citizen', accountId: null, guest: true }),
      signInStaff: (officialId) => set({ role: 'official', officialId, staffSince: Date.now(), ...(isLive && { accountId: null, adminId: null }) }),
      signInAdmin: (adminId) => set({ role: 'admin', adminId, staffSince: Date.now(), ...(isLive && { accountId: null, officialId: null }) }),
      signOutStaff: () => {
        set((s) => (s.role === 'admin' ? { adminId: null } : { officialId: null }))
        endSession(staffAuth.signOut)
      },
    }),
    {
      name: 'citypulse.session',
      // Only the choice to look around without an account. Who is signed in comes from the server at every start.
      ...(isLive && { partialize: ({ guest }: SessionState) => ({ guest }) as SessionState }),
      // A damaged or outdated save must not stop the app from opening.
      merge: (saved, current) => {
        const kept = { ...current, ...(saved as Partial<SessionState>) }
        return known.includes(kept.role) ? kept : { ...kept, role: current.role }
      },
    },
  ),
)

/** The account acting right now. Officials and admins never act as a citizen. */
export const viewerIdOf = (s: Pick<SessionState, 'role' | 'accountId'>) => (s.role === 'citizen' ? s.accountId : null)
export const useViewerId = () => useSession(viewerIdOf)

/** The official at the desk right now, or null when nobody is signed in or the session has run out. */
export const officialIdOf = (s: Pick<SessionState, 'role' | 'officialId' | 'staffSince'>, now = Date.now()) => (s.role === 'official' && now - s.staffSince < staffSession() ? s.officialId : null)
/** The administrator at work right now, on the same terms. */
export const adminIdOf = (s: Pick<SessionState, 'role' | 'adminId' | 'staffSince'>, now = Date.now()) => (s.role === 'admin' && now - s.staffSince < staffSession() ? s.adminId : null)
