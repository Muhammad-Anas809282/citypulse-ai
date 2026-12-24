import { Building2, Check, CircleDot, MapPinned, MessageCircle, Route, UserRoundCog, Users, type LucideIcon } from 'lucide-react'
import { useNavigate } from 'react-router'
import type { AppNotification, NotificationKind } from '@/domain/types'
import { cn } from '@/lib/cn'
import { useCommunity } from '@/store/community'
import { commutePath } from '../commute/paths'
import { trackPath } from '../report/paths'
import { IconButton, Tooltip } from '../ui'
import { reportPath, TimeAgo } from './parts'

const kindIcon: Record<NotificationKind, LucideIcon> = {
  status: CircleDot,
  official: Building2,
  reply: MessageCircle,
  milestone: Users,
  area_alert: MapPinned,
  commute: Route,
  account: UserRoundCog,
}

/** Opening an update marks it as read. */
export function NotificationItem({ item, onOpen, compact }: { item: AppNotification; onOpen?: () => void; compact?: boolean }) {
  const navigate = useNavigate()
  const setRead = useCommunity((s) => s.setRead)
  const Icon = kindIcon[item.kind]
  // Progress on your own report opens its timeline, where you can also answer the department.
  const own = useCommunity((s) => item.kind === 'status' && s.reports.some((r) => r.id === item.reportId && r.authorId === item.recipientId))
  const open = () => {
    setRead([item.id], true)
    onOpen?.()
    if (item.kind === 'commute') return void navigate(commutePath(item.commuteId))
    if (item.kind === 'account') return void navigate('/citizen/profile')
    navigate(!item.reportId ? '/citizen/feed' : own ? trackPath(item.reportId) : `${reportPath(item.reportId)}${item.kind === 'reply' || item.kind === 'official' ? '#comments' : ''}`)
  }
  return (
    <div className="flex items-start gap-1">
      <button type="button" onClick={open} className={cn('flex min-w-0 flex-1 items-start gap-3 rounded-md text-left transition-colors duration-150 hover:bg-hover', compact ? 'p-2.5' : 'p-3')}>
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-md', item.read ? 'bg-sunken text-ink-3' : 'bg-primary-soft text-primary-ink')}><Icon size={18} aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className={cn('flex items-center gap-2 text-body leading-5', !item.read && 'font-semibold')}>
            {item.title}
            {!item.read && <span className="size-2 shrink-0 rounded-full bg-primary"><span className="sr-only">Unread</span></span>}
          </span>
          <span className={cn('mt-0.5 block text-small text-ink-2', compact && 'line-clamp-2')}>{item.body}</span>
          <TimeAgo at={item.createdAt} className="mt-0.5 block text-small text-ink-3" />
        </span>
      </button>
      {!compact && (
        <Tooltip content={item.read ? 'Mark as unread' : 'Mark as read'}>
          <IconButton size="sm" className="mt-3" icon={item.read ? CircleDot : Check} label={`${item.read ? 'Mark as unread' : 'Mark as read'}: ${item.title}`} onClick={() => setRead([item.id], !item.read)} />
        </Tooltip>
      )}
    </div>
  )
}
