import { Compass, Lock, RefreshCw, WifiOff } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link, useLocation, useRouteError } from 'react-router'
import { Landed } from '@/boot/landed'
import { staffSignInPath } from '@/components/department/paths'
import { useRoleSwitch } from '@/components/shell/useRoleSwitch'
import { Button, Card, EmptyState } from '@/components/ui'
import type { NavItem } from '@/config/navigation'
import { roleConfig } from '@/config/roles'
import { homePath } from '@/config/public'
import { rolesWith } from '@/domain/access'
import { failureOf } from '@/lib/failure'
import { isLive } from '@/lib/mode'
import { useOnline } from '@/lib/useOnline'

export function NotFound() {
  return (
    <Card>
      <EmptyState heading="h1" icon={Compass} title="This page does not exist" action={<Button asChild><Link to={homePath}>Go to the start</Link></Button>}>
        The address may be mistyped, or the page may have moved.
      </EmptyState>
    </Card>
  )
}

export function AccessDenied({ item }: { item: Pick<NavItem, 'label' | 'requires'> }) {
  const switchRole = useRoleSwitch()
  const { pathname, search } = useLocation()
  const allowed = rolesWith(item.requires)
  return (
    <Card>
      <EmptyState
        heading="h1"
        icon={Lock}
        title={`${item.label} is not part of your role`}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {!isLive && allowed.map((role) => <Button key={role} variant="secondary" onClick={() => switchRole(role)}>View as {roleConfig[role].label.toLowerCase()}</Button>)}
            {!allowed.includes('citizen') && <Button asChild variant="ghost"><Link to={staffSignInPath(pathname + search)}>Staff sign-in</Link></Button>}
          </div>
        }
      >
        {isLive ? 'Sign in with an account that has access.' : 'In the demo you can switch to a role that has access.'}
      </EmptyState>
    </Card>
  )
}

/** Says whether the network or the app is to blame, because what to do about it differs. */
function Failed({ inside }: { inside: boolean }) {
  const online = useOnline()
  const lost = failureOf(useRouteError(), online) === 'connection'
  // Back on the network: open it without being asked.
  const waited = useRef(!online)
  useEffect(() => {
    if (!online) waited.current = true
    else if (waited.current) window.location.reload()
  }, [online])
  return (
    <Card className="w-full">
      <EmptyState
        heading="h1"
        icon={lost ? WifiOff : RefreshCw}
        title={!online ? 'You are offline' : lost ? 'This screen did not arrive' : 'This screen stopped working'}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {online && <Button onClick={() => window.location.reload()}>{lost ? 'Try again' : 'Reload the page'}</Button>}
            {inside && <Button asChild variant="ghost"><Link to={homePath}>Go to the start</Link></Button>}
          </div>
        }
      >
        {!online ? 'This screen has not been opened on this device yet. It opens by itself when the connection is back.' : lost ? 'The connection dropped on the way.' : 'Reloading usually fixes it. Everything you sent is saved.'}
      </EmptyState>
    </Card>
  )
}

/** In place of one screen. The menu stays, so there is always a way on. */
export const ScreenError = () => <Failed inside />

/** In place of everything, when there is no frame to stand in. */
export const RouteError = () => <main className="mx-auto grid min-h-dvh max-w-lg place-items-center p-4"><Failed inside={false} /><Landed /></main>
