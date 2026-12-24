import { Bell } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { inboxFor } from '@/domain/community'
import { useCommunity, useUnreadCount, useViewer } from '@/store/community'
import { NotificationItem } from '../community/NotificationList'
import { Button, IconButton, Popover } from '../ui'

export function NotificationBell() {
  const viewer = useViewer()
  const unread = useUnreadCount()
  const { notifications, setRead } = useCommunity()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  if (!viewer) return null
  const inbox = inboxFor(notifications, viewer.id)
  const close = () => setOpen(false)
  return (
    <div className="relative">
      <Popover
        label="Notifications"
        align="end"
        open={open}
        onOpenChange={setOpen}
        className="flex max-h-[min(34rem,calc(100dvh-6rem))] w-[min(24rem,calc(100vw-1.5rem))] flex-col rounded-lg p-0"
        trigger={<IconButton icon={Bell} label={unread ? `Notifications, ${unread} unread` : 'Notifications'} />}
      >
        <div className="flex items-center justify-between gap-3 py-2 pr-2 pl-4">
          <h2 className="text-h3">Notifications</h2>
          {unread > 0 && <Button variant="ghost" size="sm" onClick={() => setRead(inbox.map((n) => n.id), true)}>Mark all as read</Button>}
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto border-y border-line p-1.5">
          {inbox.slice(0, 5).map((n) => <li key={n.id}><NotificationItem compact item={n} onOpen={close} /></li>)}
          {inbox.length === 0 && <li className="px-3 py-8 text-center text-body text-ink-2">Nothing yet. Follow a report to hear about it here.</li>}
        </ul>
        <div className="p-2"><Button variant="ghost" className="w-full" onClick={() => { close(); navigate('/citizen/notifications') }}>See all</Button></div>
      </Popover>
      {unread > 0 && <span aria-hidden className="tabular pointer-events-none absolute top-1 right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full border-2 border-canvas bg-primary px-1 text-[0.625rem] leading-none font-bold text-on-primary">{unread > 9 ? '9+' : unread}</span>}
    </div>
  )
}
