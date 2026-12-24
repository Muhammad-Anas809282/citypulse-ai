import { useLocation, useNavigate } from 'react-router'
import { signInDemo, signInDemoAdmin, signInDemoOfficial } from '@/app/demo'
import { locate, navForRole } from '@/config/navigation'
import { roleConfig } from '@/config/roles'
import { can } from '@/domain/access'
import { isLive } from '@/lib/mode'
import type { Role } from '@/domain/types'
import { adminIdOf, officialIdOf, useSession } from '@/store/session'
import { toast } from '@/store/toast'

/** Switches role and, if the current screen is off limits to the new role, moves to its first screen. */
export function useRoleSwitch() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { role, accountId, setRole } = useSession()
  return (next: Role) => {
    if (next === role && (next !== 'citizen' || accountId)) return
    // Every demo role has a fictional person behind it, so nobody has to sign in to look around.
    // A live build has no one to sign in as. The role alone changes, and the screen asks who you are.
    if (isLive) setRole(next)
    else if (next === 'citizen' && !accountId) signInDemo()
    else if (next === 'official' && !officialIdOf({ ...useSession.getState(), role: 'official' })) signInDemoOfficial()
    else if (next === 'admin' && !adminIdOf({ ...useSession.getState(), role: 'admin' })) signInDemoAdmin()
    else setRole(next)
    const { requires } = locate(pathname)
    if (requires && !can(next, requires)) {
      const home = navForRole(next).find((g) => g.id !== 'design')?.items[0]
      if (home) navigate(home.path)
    }
    toast.success(`Viewing as ${roleConfig[next].label.toLowerCase()}`, 'The sidebar and main action now match this role.')
  }
}
