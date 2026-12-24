import { ArrowLeft, ArrowRight, ChevronRight, Search } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { Link, useLocation } from 'react-router'
import { groupOf, locate } from '@/config/navigation'
import { modKey } from '@/config/shortcuts'
import { roleConfig } from '@/config/roles'
import { homePath } from '@/config/public'
import { useSession, useViewerId } from '@/store/session'
import { cn } from '@/lib/cn'
import { useUi } from '@/store/ui'
import { Logo } from '../brand/Logo'
import { Button, IconButton } from '../ui/Button'
import { NotificationBell } from './NotificationBell'
import { ThemeSwitch } from './ThemeSwitch'

// Only staff need these.
const AdminBell = lazy(() => import('./AdminBell').then((m) => ({ default: m.AdminBell })))
const DeskBell = lazy(() => import('./DeskBell').then((m) => ({ default: m.DeskBell })))

function Breadcrumb() {
  const { pathname } = useLocation()
  const { item, child } = locate(pathname)
  const group = item && groupOf(item.path)
  if (!item || !group) return null
  const link = 'rounded-sm whitespace-nowrap text-ink-3 transition-colors hover:text-ink'
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 md:block">
      <ol className="flex items-center gap-1.5 text-body">
        <li className={cn(child && 'max-lg:hidden')}><Link to={group.items[0]!.path} className={link}>{group.label}</Link></li>
        <li aria-hidden className={cn(child && 'max-lg:hidden')}><ChevronRight size={15} className="text-ink-3" /></li>
        {child && <><li><Link to={item.path} className={link}>{item.label}</Link></li><li aria-hidden><ChevronRight size={15} className="text-ink-3" /></li></>}
        <li aria-current="page" className="truncate font-semibold">{(child ?? item).label}</li>
      </ol>
    </nav>
  )
}

export function Topbar() {
  const role = useSession((s) => s.role)
  const viewerId = useViewerId()
  const setSearchOpen = useUi((s) => s.setSearchOpen)
  const { item, child } = locate(useLocation().pathname)
  const { primaryAction } = roleConfig[role]
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-line bg-canvas px-3 sm:gap-3 sm:px-6">
      {/* Phones have the bar at the bottom for moving around, so the top says where the way back leads. */}
      {child && item ? (
        <Link to={item.path} aria-label={`Back to ${item.label}`} className="-ml-1 flex h-11 min-w-0 items-center gap-2 rounded-sm pr-2 text-body font-semibold md:hidden"><ArrowLeft size={21} aria-hidden className="shrink-0" /><span className="truncate">{item.label}</span></Link>
      ) : (
        <Link to={homePath} aria-label="CityPulse AI home" className="-ml-2 flex h-11 min-w-0 items-center overflow-hidden rounded-sm px-3 md:hidden"><Logo size="sm" /></Link>
      )}
      <Breadcrumb />
      <div className="flex-1" />
      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        className="hidden h-11 w-60 items-center gap-2.5 rounded-md border border-line-strong bg-surface px-3 text-left text-ink-3 transition-colors duration-150 hover:border-primary hover:text-ink xl:flex"
      >
        <Search size={18} aria-hidden />
        <span className="flex-1">Search</span>
        <kbd className="rounded-sm bg-sunken px-1.5 font-sans text-caption text-ink-2">{modKey} K</kbd>
      </button>
      <IconButton icon={Search} label="Search" className="xl:hidden" onClick={() => setSearchOpen(true)} />
      <div className="max-lg:hidden"><ThemeSwitch /></div>
      <Suspense fallback={<span className="size-11 shrink-0" />}>{role === 'official' ? <DeskBell /> : role === 'admin' ? <AdminBell /> : <NotificationBell />}</Suspense>
      {role === 'citizen' && !viewerId && <Button asChild variant="secondary" className="hidden sm:inline-flex"><Link to="/sign-in">Sign in</Link></Button>}
      <Button asChild trailingIcon={ArrowRight} className="hidden md:inline-flex"><Link to={primaryAction.path}>{primaryAction.label}</Link></Button>
    </header>
  )
}
