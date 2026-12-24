import { Bell, BellRing, Bookmark, Check, MessageCircle, Users } from 'lucide-react'
import { Link } from 'react-router'
import { commentCount, isOpen } from '@/domain/community'
import type { Report } from '@/domain/types'
import { cn } from '@/lib/cn'
import { useCommunity } from '@/store/community'
import { Button, IconButton, Tooltip } from '../ui'
import { Count, reportPath } from './parts'
import { useReportActions } from './useReportActions'

/** "I have seen this too." The one number departments sort by. */
export function ConfirmButton({ report, size = 'md', className }: { report: Report; size?: 'sm' | 'md'; className?: string }) {
  const { confirmed, confirm, mayConfirm, own } = useReportActions(report)
  if (!mayConfirm && !confirmed) {
    return (
      <span className={cn('inline-flex items-center gap-2 text-ink-2', size === 'md' ? 'h-11 text-body' : 'h-9 text-small', className)}>
        <Users size={17} aria-hidden className="text-ink-3" />
        <span><strong className="tabular text-ink">{report.confirmCount}</strong> confirmed{own && isOpen(report) ? ' your report' : ''}</span>
      </span>
    )
  }
  return (
    <Tooltip content={confirmed ? 'You confirmed this. Press to undo.' : 'I have seen this too'}>
      <Button
        size={size}
        variant="secondary"
        icon={confirmed ? Check : Users}
        aria-pressed={confirmed}
        // Once a report closes, the record stands.
        disabled={!mayConfirm}
        onClick={confirm}
        className={cn('px-3', confirmed && 'border-primary bg-primary-soft text-primary-ink', className)}
      >
        {confirmed ? 'Confirmed' : 'Confirm'}
        <Count value={report.confirmCount} className={confirmed ? undefined : 'text-ink-3'} />
      </Button>
    </Tooltip>
  )
}

export function ReportActions({ report, commentsHref }: { report: Report; commentsHref?: string }) {
  const count = useCommunity((s) => commentCount(s.comments, report.id))
  const { saved, followed, save, follow } = useReportActions(report)
  return (
    <div className="flex flex-wrap items-center gap-1">
      <ConfirmButton report={report} />
      <Button asChild variant="ghost" icon={MessageCircle} className="px-2.5">
        <Link to={commentsHref ?? `${reportPath(report.id)}#comments`} aria-label={`${count} ${count === 1 ? 'comment' : 'comments'} on ${report.title}`}>
          <Count value={count} />
          <span className="max-sm:hidden">{count === 1 ? 'comment' : 'comments'}</span>
        </Link>
      </Button>
      <span className="ml-auto flex gap-1">
        <Tooltip content={followed ? 'Following' : 'Follow for updates'}>
          <IconButton icon={followed ? BellRing : Bell} label={followed ? 'Stop following this report' : 'Follow this report'} aria-pressed={followed} onClick={follow} className={cn(followed && 'text-primary')} />
        </Tooltip>
        <Tooltip content={saved ? 'Saved' : 'Save for later'}>
          <IconButton icon={Bookmark} label={saved ? 'Remove from saved' : 'Save this report'} aria-pressed={saved} onClick={save} className={cn(saved && 'text-primary [&_svg]:fill-current')} />
        </Tooltip>
      </span>
    </div>
  )
}
