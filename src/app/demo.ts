import { auth } from '@/data/auth'
import { DEMO_CITIZEN_ID } from '@/data/community'
import { DEMO_ADMIN_ID } from '@/data/platform'
import { DEMO_OFFICIAL_ID } from '@/data/staff'
import { mediaStorage } from '@/data/mediaStore'
import { useCommunity } from '@/store/community'
import { useDraft } from '@/store/draft'
import { useNotices } from '@/store/notices'
import { useOperations } from '@/store/operations'
import { usePlatform } from '@/store/platform'
import { useSession } from '@/store/session'
import { useTravel } from '@/store/travel'
import { useTrip } from '@/store/trip'

/** Puts everything back to its starting point. Signs in the original demo citizen, unless an administrator pressed it and wants to stay. */
export async function resetDemo({ stay = false } = {}) {
  auth.forgetLocalAccounts()
  useDraft.getState().discard()
  // Private browsing can refuse storage. The rest of the reset should still happen.
  await mediaStorage.clear().catch(() => undefined)
  await Promise.all([usePlatform.getState().reload(), useCommunity.getState().reload(), useTravel.getState().reload()])
  // Work orders are built from the reports, so they come after.
  useNotices.getState().clear()
  await useOperations.getState().reload()
  useTrip.getState().clear()
  if (stay) return
  useSession.setState({ officialId: null, adminId: null, staffSince: 0 })
  useSession.getState().signIn(DEMO_CITIZEN_ID)
}

export const signInDemo = () => useSession.getState().signIn(DEMO_CITIZEN_ID)
export const signInDemoOfficial = () => useSession.getState().signInStaff(DEMO_OFFICIAL_ID)
export const signInDemoAdmin = () => useSession.getState().signInAdmin(DEMO_ADMIN_ID)
