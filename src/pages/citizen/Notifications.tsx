import { BellOff, CheckCheck, SlidersHorizontal } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { AccountOnly } from '@/components/community/AccountOnly'
import { NotificationItem } from '@/components/community/NotificationList'
import { PageHeader } from '@/components/PageHeader'
import { Reveal } from '@/components/motion/Reveal'
import { Button, Card, DemoTag, EmptyState, Segmented } from '@/components/ui'
import { inboxFor, type NotificationFilter } from '@/domain/community'
import type { Citizen } from '@/domain/types'
import { ease } from '@/lib/motion'
import { isToday, useNow } from '@/lib/time'
import { useCommunity } from '@/store/community'

const filters: { value: NotificationFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'reports', label: 'Reports' },
  { value: 'area', label: 'Areas' },
  { value: 'commute', label: 'Commute' },
]
const emptyText: Record<NotificationFilter, string> = {
  all: 'Follow a report or leave a comment, and updates will arrive here.',
  unread: 'You have read everything.',
  reports: 'Updates on your reports and the ones you follow will arrive here.',
  area: 'We will tell you when something serious happens in your areas.',
  commute: 'Save a commute, and we will warn you before you leave when something is wrong on the way.',
}

function Inbox({ viewer }: { viewer: Citizen }) {
  const { notifications, setRead } = useCommunity()
  const [filter, setFilter] = useState<NotificationFilter>('all')
  const now = useNow()
  const items = inboxFor(notifications, viewer.id, filter)
  const unread = inboxFor(notifications, viewer.id, 'unread')
  const groups = [
    { label: 'Today', items: items.filter((n) => isToday(n.createdAt, now)) },
    { label: 'Earlier', items: items.filter((n) => !isToday(n.createdAt, now)) },
  ].filter((g) => g.items.length)

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Notifications" description={unread.length ? `${unread.length} new since you last looked.` : 'You are up to date.'} aside={<DemoTag />} />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Show" options={filters} value={filter} onValueChange={setFilter} />
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" icon={CheckCheck} disabled={!unread.length} onClick={() => setRead(unread.map((n) => n.id), true)}>Mark all as read</Button>
          <Button asChild variant="ghost" size="sm" icon={SlidersHorizontal}><Link to="/citizen/profile#alerts">Alert settings</Link></Button>
        </div>
      </div>
      {groups.length === 0 && <Card><EmptyState icon={BellOff} title="Nothing here">{emptyText[filter]}</EmptyState></Card>}
      {groups.map((group, i) => (
        <Reveal key={group.label} from={i ? 'right' : 'left'} className="mb-6">
          <h2 className="mb-2 text-h3">{group.label}</h2>
          <Card padded={false} className="p-1.5">
            <ul>
              <AnimatePresence initial={false}>
                {group.items.map((n) => (
                  <motion.li key={n.id} layout="position" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ duration: 0.25, ease: ease.out }}>
                    <NotificationItem item={n} />
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </Card>
        </Reveal>
      ))}
    </div>
  )
}

export default function Notifications() {
  return <AccountOnly title="Sign in to see your notifications" why="We tell you when a department replies, a report you follow changes, or something serious happens nearby." path="/citizen/notifications">{(viewer) => <Inbox viewer={viewer} />}</AccountOnly>
}
