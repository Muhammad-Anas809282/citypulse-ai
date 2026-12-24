import { PanelLeft, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { Link } from 'react-router'
import { homePath } from '@/config/public'
import { cn } from '@/lib/cn'
import { useMedia, widths } from '@/lib/useMedia'
import { useReturnFocus } from '@/lib/useReturnFocus'
import { useUi } from '@/store/ui'
import { LivingMark, Logo } from '../brand/Logo'
import { Tooltip } from '../ui/Overlay'
import { RoleSwitcher } from './RoleSwitcher'
import { SidebarNav } from './SidebarNav'
import { ThemeSwitch } from './ThemeSwitch'

const sideButton = 'grid size-10 shrink-0 pointer-coarse:size-11 place-items-center rounded-md text-side-ink-2 transition-colors duration-150 hover:bg-side-raised hover:text-side-ink focus-visible:outline-side-accent'

/** The whole menu on a desktop, or a rail of icons. Tablets always have the rail, and it opens the whole menu over the page. */
export function Sidebar() {
  const { sidebarCollapsed, toggleSidebar, setMobileNavOpen } = useUi()
  const desktop = useMedia(widths.desktop)
  const collapsed = sidebarCollapsed || !desktop
  const label = !desktop ? 'Open the whole menu' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'
  return (
    <aside className={cn('fixed inset-y-0 left-0 z-30 hidden flex-col bg-side text-side-ink transition-[width] duration-200 ease-out md:flex', collapsed ? 'w-18' : 'w-66')}>
      <div className={cn('flex h-16 shrink-0 items-center gap-2 px-3', collapsed ? 'justify-center' : 'justify-between pl-5')}>
        {!collapsed && <Link to={homePath} aria-label="CityPulse AI home" className="inline-flex rounded-sm focus-visible:outline-side-accent"><Logo size="sm" tone="on-dark" /></Link>}
        <Tooltip side="right" content={label}>
          <button type="button" aria-label={label} aria-expanded={desktop ? !collapsed : undefined} aria-haspopup={desktop ? undefined : 'dialog'} onClick={desktop ? toggleSidebar : () => setMobileNavOpen(true)} className={cn(sideButton, 'group')}>
            {collapsed ? <LivingMark tone="on-dark" className="h-6 text-side-ink" /> : <PanelLeft size={19} aria-hidden />}
          </button>
        </Tooltip>
      </div>
      <SidebarNav collapsed={collapsed} />
      <div className="border-t border-side-line p-3"><RoleSwitcher collapsed={collapsed} /></div>
    </aside>
  )
}

export function MobileSidebar() {
  const { mobileNavOpen, setMobileNavOpen } = useUi()
  const close = () => setMobileNavOpen(false)
  const focus = useReturnFocus()
  return (
    <Dialog.Root open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="layer-overlay fixed inset-0 z-40 bg-scrim/60" />
        <Dialog.Content {...focus} aria-describedby="" className="layer-left fixed inset-y-0 left-0 z-50 flex w-[min(20rem,86vw)] flex-col bg-side text-side-ink outline-none">
          <Dialog.Title className="sr-only">Menu</Dialog.Title>
          <div className="flex h-16 shrink-0 items-center justify-between pr-3 pl-5">
            <Logo size="sm" tone="on-dark" />
            <Dialog.Close aria-label="Close menu" className={sideButton}><X size={20} aria-hidden /></Dialog.Close>
          </div>
          <SidebarNav onNavigate={close} />
          <div className="flex items-center justify-between gap-3 border-t border-side-line px-5 py-3 text-body lg:hidden"><span className="text-side-ink-2">Theme</span><ThemeSwitch /></div>
          <div className="border-t border-side-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"><RoleSwitcher /></div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
