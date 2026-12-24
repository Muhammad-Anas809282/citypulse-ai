import { BadgeCheck, Bell, Scale, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useAdminPerson } from '@/store/directory'
import { appealPath, casePath, requestPath } from '../admin/paths'
import { useWaiting } from '../admin/useWaiting'
import { TimeAgo } from '../community/parts'
import { IconButton, Popover } from '../ui'

const look = { case: { icon: ShieldAlert, path: casePath }, appeal: { icon: Scale, path: appealPath }, request: { icon: BadgeCheck, path: requestPath } }

/** Everything that waits for an administrator, longest wait first. It empties only when the work is done. */
export function AdminBell() {
  const admin = useAdminPerson()
  const { items } = useWaiting()
  const [open, setOpen] = useState(false)
  if (!admin) return null
  return (
    <div className="relative">
      <Popover
        label="Waiting for you"
        align="end"
        open={open}
        onOpenChange={setOpen}
        className="flex max-h-[min(34rem,calc(100dvh-6rem))] w-[min(24rem,calc(100vw-1.5rem))] flex-col rounded-lg p-0"
        trigger={<IconButton icon={Bell} label={items.length ? `Waiting for you, ${items.length}` : 'Waiting for you'} />}
      >
        <h2 className="px-4 py-3 text-h3">Waiting for you</h2>
        <ul className="min-h-0 flex-1 overflow-y-auto border-t border-line p-1.5">
          {items.map((i) => {
            const { icon: Icon, path } = look[i.kind]
            return (
              <li key={i.id}>
                <Link to={path(i.id)} onClick={() => setOpen(false)} className="flex items-start gap-3 rounded-md p-2.5 transition-colors duration-150 hover:bg-hover">
                  <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary-soft text-primary-ink"><Icon size={18} aria-hidden /></span>
                  <span className="min-w-0 flex-1"><span className="block text-body leading-5 font-semibold">{i.title}</span><span className="mt-0.5 line-clamp-2 block text-small text-ink-2">{i.body}</span><TimeAgo at={i.at} className="mt-0.5 block text-small text-ink-3" /></span>
                </Link>
              </li>
            )
          })}
          {items.length === 0 && <li className="px-3 py-8 text-center text-body text-ink-2">Nothing is waiting. Well done.</li>}
        </ul>
      </Popover>
      {items.length > 0 && <span aria-hidden className="tabular pointer-events-none absolute top-1 right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full border-2 border-canvas bg-primary px-1 text-[0.625rem] leading-none font-bold text-on-primary">{items.length > 9 ? '9+' : items.length}</span>}
    </div>
  )
}
