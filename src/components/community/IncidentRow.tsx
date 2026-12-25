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
        {/* The button shares the line of the title only, so everything under it has the whole width. */}
        <div className="flex items-start gap-2">
          <h3 className="min-w-0 flex-1 text-h3"><Link to={reportPath(report.id)} className="rounded-sm transition-colors duration-150 hover:text-primary"><Highlight text={report.title} query={query} /></Link></h3>
          {action && <div className="-my-2.5 shrink-0 max-sm:-mr-2">{action}</div>}
        </div>
        <p className="mt-0.5 mb-2 text-small text-ink-3"><span className="whitespace-nowrap"><Highlight text={report.area} query={query} />,</span> <TimeAgo at={report.createdAt} />. {category?.label}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><SeverityBadge level={report.severity} /><StatusBadge status={report.status} /></div>
      </div>
    </article>
  )
}
