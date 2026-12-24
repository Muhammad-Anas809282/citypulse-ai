import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { admins } from '@/data/platform'
import type { Role } from '@/domain/types'
import { usePlatform } from './platform'

/** A staff session ends by itself, so a shared desk is never left open overnight. Administrators set how long it lasts. */
export const staffSession = () => usePlatform.getState().settings.staffHours * 3_600_000

/**
 * Simulated session. Citizens sign in with a phone number, department staff and administrators with a staff number.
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
      signIn: (accountId) => set({ role: 'citizen', accountId, guest: false }),
      signOut: () => set({ accountId: null, guest: false }),
      browseAsGuest: () => set({ role: 'citizen', accountId: null, guest: true }),
      signInStaff: (officialId) => set({ role: 'official', officialId, staffSince: Date.now() }),
      signInAdmin: (adminId) => set({ role: 'admin', adminId, staffSince: Date.now() }),
      signOutStaff: () => set((s) => (s.role === 'admin' ? { adminId: null } : { officialId: null })),
    }),
    {
      name: 'citypulse.session',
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
export function useAdminPerson() {
  const id = useSession((s) => adminIdOf(s))
  return admins.find((a) => a.id === id) ?? null
}
export const adminNow = () => admins.find((a) => a.id === adminIdOf(useSession.getState())) ?? null
