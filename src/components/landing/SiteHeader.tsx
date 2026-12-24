import { ArrowRight, LogIn, Menu, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { homePath, siteNav } from '@/config/public'
import { can } from '@/domain/access'
import { cn } from '@/lib/cn'
import { isLive } from '@/lib/mode'
import { useViewer } from '@/store/community'
import { useAdminPerson, useOfficial } from '@/store/directory'
import { useSession } from '@/store/session'
import { HeartbeatSwitch } from '../brand/HeartbeatSwitch'
import { Logo } from '../brand/Logo'
import { wizardPath } from '../report/paths'
import { ThemeSwitch } from '../shell/ThemeSwitch'
import { Button, IconButton } from '../ui'
import { EnterLink, SectionLink } from './parts'

/** Whoever is already inside goes back to their own screen. Everyone else signs in. */
function Door({ className, onGo }: { className?: string; onGo?: () => void }) {
  const inside = [useViewer(), useOfficial(), useAdminPerson()].some(Boolean)
  return inside
    ? <Button asChild variant="ghost" trailingIcon={ArrowRight} className={className}><Link to={homePath} onClick={onGo}>Open the app</Link></Button>
    : <Button asChild variant="ghost" icon={LogIn} className={className}><Link to="/sign-in" onClick={onGo}>Sign in</Link></Button>
}

function Menus({ onGo }: { onGo?: () => void }) {
  return siteNav.map((s) => (
    <li key={s.id}>
      <SectionLink
        id={s.id}
        onClick={onGo}
        className="group relative flex h-11 items-center rounded-sm px-3 text-small font-semibold whitespace-nowrap text-ink-2 transition-colors duration-150 hover:text-ink max-xl:h-13 max-xl:px-0 max-xl:text-h2 max-xl:text-ink"
      >
        {s.label}
        {/* The underline is drawn from the left, and leaves to the right. */}
        <span aria-hidden className="absolute inset-x-3 bottom-2 h-0.5 origin-right scale-x-0 rounded-full bg-primary transition-transform duration-250 ease-out group-hover:origin-left group-hover:scale-x-100 max-xl:hidden" />
      </SectionLink>
    </li>
  ))
}

/** Clear over the night at the top of the page, solid once the page has moved. */
export function SiteHeader({ overNight = false }: { overNight?: boolean }) {
  const [moved, setMoved] = useState(false)
  const [open, setOpen] = useState(false)
  const role = useSession((s) => s.role)
  useEffect(() => {
    const check = () => setMoved(window.scrollY > 24)
    check()
    window.addEventListener('scroll', check, { passive: true })
    return () => window.removeEventListener('scroll', check)
  }, [])
  const clear = overNight && !moved
  return (
    <header data-theme={clear ? 'dark' : undefined} className={cn('fixed inset-x-0 top-0 z-50 text-ink transition-[background-color,box-shadow] duration-200 ease-out', clear ? 'bg-transparent' : 'bg-surface shadow-card')}>
      <div className="mx-auto flex h-18 max-w-[88rem] items-center gap-2 px-4 sm:px-8">
        <Link to="/" aria-label="CityPulse AI, public site" onClick={() => window.scrollTo({ top: 0 })} className="hit relative mr-auto inline-flex rounded-sm xl:mr-5"><Logo size="sm" tone={clear ? 'on-dark' : 'colour'} /></Link>
        <nav aria-label="Main" className="mr-auto hidden xl:block"><ul className="flex"><Menus /></ul></nav>
        {/* It is in the footer too, so it gives way first. */}
        <div className="max-[86rem]:hidden"><ThemeSwitch /></div>
        <Door className="max-sm:hidden" />
        <Button asChild trailingIcon={ArrowRight} className="max-sm:hidden"><EnterLink to={wizardPath()}>Report a problem</EnterLink></Button>
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger asChild><IconButton icon={Menu} label="Open menu" className="xl:hidden" /></Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="layer-overlay fixed inset-0 z-60 bg-scrim/60" />
            <Dialog.Content aria-describedby={undefined} className="layer-right fixed inset-y-0 right-0 z-60 flex w-full max-w-sm flex-col overflow-y-auto bg-surface p-4 shadow-float outline-none sm:p-6">
              <div className="flex items-center justify-between"><Dialog.Title className="sr-only">Menu</Dialog.Title><Logo size="sm" /><Dialog.Close asChild><IconButton icon={X} label="Close menu" /></Dialog.Close></div>
              <nav aria-label="Main" className="mt-6"><ul className="divide-y divide-line border-y border-line"><Menus onGo={() => setOpen(false)} /></ul></nav>
              <div className="mt-6 grid gap-2.5">
                <Button asChild size="lg" trailingIcon={ArrowRight}><EnterLink to={wizardPath()} onClick={() => setOpen(false)}>Report a problem</EnterLink></Button>
                <Door className="h-13" onGo={() => setOpen(false)} />
              </div>
              <div className="mt-auto flex items-center justify-between gap-3 pt-8 text-small text-ink-3">{can(role, 'report.create') ? (isLive ? '' : 'Demonstration platform') : 'You are viewing as staff'}<span className="flex items-center gap-1"><HeartbeatSwitch /><ThemeSwitch /></span></div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </header>
  )
}
