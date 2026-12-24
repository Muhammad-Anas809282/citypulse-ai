import { can } from '@/domain/access'
import { useSession } from '@/store/session'
import { isSuspended } from '@/domain/platform'
import { useViewer } from '@/store/community'
import { toast } from '@/store/toast'
import { useUi } from '@/store/ui'

/** Runs an action for signed-in citizens. Guests are asked to sign in; staff roles are told why not. */
export function useAccountGate() {
  const { role, accountId } = useSession()
  const viewer = useViewer()
  const askToSignIn = useUi((s) => s.askToSignIn)
  return (reason: string, run: () => void) => {
    if (!can(role, 'community.engage')) toast.info('Only citizens can do this', 'Switch to the citizen role to take part in the feed.')
    else if (isSuspended(viewer, Date.now())) toast.info('Your account is paused', 'You can read everything, but not take part for now.')
    else if (accountId) run()
    else askToSignIn(reason)
  }
}
