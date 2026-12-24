import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Report } from '@/domain/types'
import { useCategory } from '@/store/directory'
import { MediaImage } from '../media/MediaImage'
import { CategoryIcon, SeverityBadge, StatusBadge } from '../ui'
import { Highlight } from './Highlight'
import { reportPath, TimeAgo } from './parts'

/** A report in one line, for lists where a full card would be too much. */
export function IncidentRow({ report, action, query }: { report: Report; action?: ReactNode; query?: string }) {
  const category = useCategory(report.category)
  const cover = report.media[0]
  return (
    <article className="flex items-start gap-4 py-4">
      <Link to={reportPath(report.id)} tabIndex={-1} aria-hidden className="w-24 shrink-0 overflow-hidden rounded-md [aspect-ratio:8/5] sm:w-32">
        {cover ? <MediaImage media={cover} /> : <span className="grid size-full place-items-center bg-sunken"><CategoryIcon id={report.category} size="sm" /></span>}
      </Link>
      <div className="min-w-0 flex-1">
        <h3 className="text-h3"><Link to={reportPath(report.id)} className="rounded-sm transition-colors duration-150 hover:text-primary"><Highlight text={report.title} query={query} /></Link></h3>
        <p className="mt-0.5 mb-2 text-small text-ink-3"><Highlight text={report.area} query={query} />, <TimeAgo at={report.createdAt} />. {category?.label}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><SeverityBadge level={report.severity} /><StatusBadge status={report.status} /></div>
      </div>
      {action}
    </article>
  )
}
