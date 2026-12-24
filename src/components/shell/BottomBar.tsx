import { Menu } from 'lucide-react'
import { motion } from 'motion/react'
import { useMemo } from 'react'
import { Link, useLocation } from 'react-router'
import { locate, tabsFor, type Tab } from '@/config/navigation'
import { isHeld } from '@/domain/community'
import { needsDecision, orderFor, stageOf } from '@/domain/operations'
import { cn } from '@/lib/cn'
import { glide } from '@/lib/motion'
import { useCommunity } from '@/store/community'
import { useAdminPerson, useOfficial } from '@/store/directory'
import { useOperations } from '@/store/operations'
import { useSession } from '@/store/session'
import { useUi } from '@/store/ui'
import { useWaiting } from '../admin/useWaiting'

const Dot = ({ count }: { count: number }) => (count > 0 ? <span aria-hidden className="tabular absolute -top-1 left-[calc(50%+0.375rem)] grid h-4.5 min-w-4.5 place-items-center rounded-full bg-primary px-1 text-[0.6875rem] leading-none font-bold text-on-primary ring-2 ring-surface">{count > 99 ? '99+' : count}</span> : null)

/** Reports that need a decision from the official's department, the same ones the queue lists. */
function useDeskCount(): number {
  const department = useOfficial()?.departmentId
  const reports = useCommunity((s) => s.reports)
  const orders = useOperations((s) => s.orders)
  return useMemo(() => (department ? reports.filter((r) => r.departmentId === department && !isHeld(r) && needsDecision(stageOf(r, orderFor(r, orders)))).length : 0), [reports, orders, department])
}
function DeskTab(props: { tab: Tab; current: boolean }) {
  return <Place {...props} count={useDeskCount()} />
}
function ModerationTab(props: { tab: Tab; current: boolean }) {
  const cases = useWaiting().items.filter((i) => i.kind === 'case').length
  return <Place {...props} count={useAdminPerson() ? cases : 0} />
}
/** Places that count what waits there. Each counts only for the role that sees it. */
const counted: Record<string, typeof DeskTab> = { '/department/queue': DeskTab, '/admin/moderation': ModerationTab }

const place = 'relative flex h-16 w-full flex-col items-center justify-center gap-1 rounded-md text-[0.6875rem] leading-none font-semibold transition-[color,scale] duration-150 -outline-offset-3 active:scale-[0.95]'

function Place({ tab: { item, short, main }, current, count = 0 }: { tab: Tab; current: boolean; count?: number }) {
  const Icon = item.icon
  return (
    <Link to={item.path} aria-current={current ? 'page' : undefined} aria-label={count ? `${item.label}, ${count} waiting` : item.label} className={cn(place, current ? 'text-primary-ink' : 'text-ink-2')}>
      <span className={cn('relative isolate grid h-8 place-items-center', main ? 'w-12 rounded-full bg-primary text-on-primary' : 'w-14')}>
        {current && !main && <motion.span layoutId="bottom-bar-here" transition={glide} className="absolute inset-0 -z-10 rounded-full bg-primary-soft" />}
        <Icon size={21} strokeWidth={current || main ? 2.3 : 1.9} aria-hidden />
        <Dot count={count} />
      </span>
      <span aria-hidden>{short}</span>
    </Link>
  )
}

/** The main screens of a role, where a thumb can reach them. Phones only. */
export function BottomBar() {
  const role = useSession((s) => s.role)
  const { mobileNavOpen, setMobileNavOpen } = useUi()
  const here = locate(useLocation().pathname).item?.path
  const tabs = tabsFor(role)
  const elsewhere = !tabs.some((t) => t.item.path === here)
  return (
    <nav data-bottom-bar aria-label="Main screens" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5 px-1">
        {tabs.map((t) => {
          const Shown = counted[t.item.path] ?? Place
          return <li key={t.item.path}><Shown tab={t} current={t.item.path === here} /></li>
        })}
        <li>
          <button type="button" aria-haspopup="dialog" aria-expanded={mobileNavOpen} aria-label="More: menu, account and theme" onClick={() => setMobileNavOpen(true)} className={cn(place, elsewhere ? 'text-primary-ink' : 'text-ink-2')}>
            <span className="relative isolate grid h-8 w-14 place-items-center">
              {elsewhere && <motion.span layoutId="bottom-bar-here" transition={glide} className="absolute inset-0 -z-10 rounded-full bg-primary-soft" />}
              <Menu size={21} strokeWidth={elsewhere ? 2.3 : 1.9} aria-hidden />
            </span>
            <span aria-hidden>More</span>
          </button>
        </li>
      </ul>
    </nav>
  )
}
