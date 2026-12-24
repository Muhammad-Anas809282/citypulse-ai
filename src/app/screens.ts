import { lazy, type ComponentType } from 'react'
import { matchPath } from 'react-router'
import { aboutPath, demoPath, homePath } from '@/config/public'

/** What a screen looks like from far away, so its place can be held while its file arrives. */
export type Shape = 'list' | 'board' | 'table' | 'form' | 'detail' | 'map' | 'plain'
type Load = () => Promise<{ default: ComponentType }>

/** A weak connection drops files. One more try, a moment later, saves most of them. */
const twice = (load: Load): Load => () => load().catch(() => new Promise((later) => setTimeout(later, 900)).then(load))
const file = (shape: Shape, load: Load) => ({ shape, load: twice(load), Screen: lazy(twice(load)) })

/**
 * Finished screens by path. The menu in config/navigation decides which paths exist. Anything without an entry here
 * shows ModulePage.
 */
export const screens: Record<string, ReturnType<typeof file>> = {
  // The design system section is switched off. See the design group in config/navigation.ts.
  // '/design/brand': file('plain', () => import('@/pages/design/Brand')),
  // '/design/colour': file('plain', () => import('@/pages/design/Colour')),
  // '/design/type': file('plain', () => import('@/pages/design/Typography')),
  // '/design/icons': file('plain', () => import('@/pages/design/Icons')),
  // '/design/components': file('plain', () => import('@/pages/design/Components')),
  // '/design/roles': file('plain', () => import('@/pages/design/Roles')),
  '/citizen/feed': file('list', () => import('@/pages/citizen/Feed')),
  '/citizen/incidents/:id': file('detail', () => import('@/pages/citizen/Incident')),
  '/citizen/report': file('form', () => import('@/pages/citizen/Report')),
  '/citizen/report/sent/:id': file('detail', () => import('@/pages/citizen/ReportSent')),
  '/citizen/reports': file('list', () => import('@/pages/citizen/MyReports')),
  '/citizen/reports/:id': file('detail', () => import('@/pages/citizen/TrackReport')),
  '/citizen/map': file('map', () => import('@/pages/citizen/CityMap')),
  '/citizen/commute': file('map', () => import('@/pages/citizen/Commute')),
  '/citizen/people/:id': file('detail', () => import('@/pages/citizen/Person')),
  '/citizen/search': file('list', () => import('@/pages/citizen/Search')),
  '/citizen/saved': file('list', () => import('@/pages/citizen/Saved')),
  '/citizen/notifications': file('list', () => import('@/pages/citizen/Notifications')),
  '/citizen/profile': file('detail', () => import('@/pages/citizen/Profile')),
  '/department/overview': file('board', () => import('@/pages/department/Overview')),
  '/department/queue': file('list', () => import('@/pages/department/Queue')),
  '/department/work-orders': file('table', () => import('@/pages/department/WorkOrders')),
  '/department/work-orders/:id': file('detail', () => import('@/pages/department/Job')),
  '/department/officers': file('board', () => import('@/pages/department/Officers')),
  '/department/jurisdiction': file('map', () => import('@/pages/department/Jurisdiction')),
  '/department/analytics': file('board', () => import('@/pages/department/Analytics')),
  '/admin/overview': file('board', () => import('@/pages/admin/Overview')),
  '/admin/intelligence': file('board', () => import('@/pages/admin/Intelligence')),
  '/admin/moderation': file('list', () => import('@/pages/admin/Moderation')),
  '/admin/appeals': file('list', () => import('@/pages/admin/Appeals')),
  '/admin/analytics': file('board', () => import('@/pages/admin/CityAnalytics')),
  '/admin/citizens': file('table', () => import('@/pages/admin/Citizens')),
  '/admin/departments': file('board', () => import('@/pages/admin/Departments')),
  '/admin/verification': file('table', () => import('@/pages/admin/Verification')),
  '/admin/rules': file('form', () => import('@/pages/admin/Rules')),
  '/admin/jurisdictions': file('map', () => import('@/pages/admin/Jurisdictions')),
  '/admin/audit': file('list', () => import('@/pages/admin/Audit')),
  '/admin/settings': file('form', () => import('@/pages/admin/Settings')),
}

/** Pages without the menu around them. */
export const openPages: Record<string, ReturnType<typeof file>> = {
  '/': file('plain', () => import('@/pages/public/Landing')),
  [aboutPath]: file('plain', () => import('@/pages/public/AboutDemo')),
  [demoPath]: file('plain', () => import('@/pages/public/Demo')),
  '/sign-in': file('form', () => import('@/pages/auth/SignIn')),
  '/staff/sign-in': file('form', () => import('@/pages/auth/StaffSignIn')),
  '/staff/request': file('form', () => import('@/pages/auth/StaffRequest')),
  '/onboarding': file('form', () => import('@/pages/auth/Onboarding')),
}

/** The menu, bars and everything else around a screen. Visitors to the public pages never fetch it. */
export const shell = file('plain', () => import('@/components/shell/AppShell'))

const pathAt = (pathname: string) => Object.keys(screens).find((path) => matchPath(path, pathname))
export const shapeAt = (pathname: string): Shape => screens[pathAt(pathname) ?? '']?.shape ?? 'plain'

/** People who asked their phone to save data only get what they open. */
const savesData = () => {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  return Boolean(connection?.saveData || connection?.effectiveType?.includes('2g'))
}

const quiet = (load: Load) => void load().catch(() => {})

/** Fetches the files of the screen at an address before it is opened. Asking twice costs nothing. */
export function preload(pathname: string, { asked = false } = {}) {
  if (!asked && savesData()) return
  const open = openPages[pathname]
  if (open) return quiet(open.load)
  const path = pathAt(pathname)
  if (path || pathname === homePath) quiet(shell.load)
  if (path) quiet(screens[path]!.load)
}

/** A link under the pointer, under a finger or in focus is about to be opened. Listens once for the whole app. */
export function preloadOnIntent() {
  const about = (e: Event) => {
    const link = e.target instanceof Element ? e.target.closest('a') : null
    if (link?.origin === window.location.origin && link.pathname !== window.location.pathname) preload(link.pathname)
  }
  const events = ['pointerover', 'touchstart', 'focusin'] as const
  events.forEach((name) => document.addEventListener(name, about, { passive: true }))
  return () => events.forEach((name) => document.removeEventListener(name, about))
}

/** Fetches something ahead of time, when nothing else is going on. Returns a way to call it off. */
export function fetchWhenIdle(start: () => void) {
  if (savesData()) return () => {}
  if (!('requestIdleCallback' in window)) {
    const timer = setTimeout(start, 2500)
    return () => clearTimeout(timer)
  }
  const id = window.requestIdleCallback(start, { timeout: 6000 })
  return () => window.cancelIdleCallback(id)
}
