import { lazy, Suspense, useEffect } from 'react'
import { Outlet, ScrollRestoration, useLocation } from 'react-router'
import { fetchWhenIdle, preload } from '@/app/screens'
import { landed } from '@/boot/landed'
import { locate, tabsFor } from '@/config/navigation'
import { cn } from '@/lib/cn'
import { useGuide } from '@/store/guide'
import { useSession } from '@/store/session'
import { useUi } from '@/store/ui'
import { SignInPrompt } from '../community/SignInPrompt'
import { Toaster } from '../ui/Feedback'
import { TooltipProvider } from '../ui/Overlay'
import { Arrival, ArrivalRegion } from './Arrival'
import { BottomBar } from './BottomBar'
import { CommandPalette, loadPalette } from './CommandPalette'
import { KeyboardHelp } from './KeyboardHelp'
import { Notices } from './Notices'
import { ScreenFallback } from './ScreenFallback'
import { MobileSidebar, Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

// Only fetched when somebody starts the guided demo.
const Guide = lazy(() => import('../guide/Guide'))

export default function AppShell() {
  const { pathname } = useLocation()
  const collapsed = useUi((s) => s.sidebarCollapsed)
  const role = useSession((s) => s.role)
  const guided = useGuide((s) => s.status !== 'off')
  const { item, child } = locate(pathname)
  const full = item?.layout === 'full' && !child

  useEffect(() => {
    const label = locate(pathname).label
    document.title = label ? `${label} · CityPulse AI` : 'CityPulse AI'
  }, [pathname])
  // Normally the first screen ends the loading screen. If its file is late, the menu is ready all the same.
  useEffect(() => {
    const timer = setTimeout(landed, 700)
    return () => clearTimeout(timer)
  }, [])
  // The main screens of a role and the search window are one press away, so they are fetched once this one has settled.
  useEffect(() => fetchWhenIdle(() => {
    tabsFor(role).forEach((t) => preload(t.item.path))
    void loadPalette().catch(() => {})
  }), [role])

  return (
    <TooltipProvider>
      <a href="#main" className="fixed top-2 left-2 z-80 -translate-y-20 rounded-md bg-primary px-4 py-2.5 font-semibold text-on-primary focus:translate-y-0">Skip to content</a>
      <Sidebar />
      <MobileSidebar />
      {/* A map screen fills what is left of the window on small screens. Everything else scrolls with the page. */}
      <div className={cn('flex min-h-dvh flex-col pb-(--bar) transition-[padding] duration-200 ease-out md:pl-18', !collapsed && 'lg:pl-66', full && 'max-lg:h-dvh')}>
        <Topbar />
        <Notices />
        <main id="main" tabIndex={-1} className={cn('w-full flex-1 overflow-x-clip outline-none', full ? 'max-lg:min-h-0' : 'px-4 py-6 sm:px-6 sm:py-8')}>
          <div className={cn(full ? 'max-lg:h-full' : 'mx-auto max-w-6xl')}>
            {/* A new screen gets its own boundary, so a press answers at once, even while the file is on its way. */}
            <Suspense key={child?.path ?? pathname} fallback={<ScreenFallback />}><Outlet /><Arrival pathname={pathname} /></Suspense>
          </div>
        </main>
      </div>
      <BottomBar />
      {guided && <Suspense><Guide /></Suspense>}
      <CommandPalette />
      <KeyboardHelp />
      <ArrivalRegion />
      <SignInPrompt />
      <Toaster />
      <ScrollRestoration />
    </TooltipProvider>
  )
}
