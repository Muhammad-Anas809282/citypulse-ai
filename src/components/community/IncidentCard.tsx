import { Building2, Ellipsis, Flag, Link2, MapPin } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { latestOfficial } from '@/domain/community'
import type { Report } from '@/domain/types'
import { useCommunity } from '@/store/community'
import { useCategory, useDepartment } from '@/store/directory'
import { MediaGallery } from '../media/MediaGallery'
import { Card, categoryIcon, IconButton, Menu, SeverityBadge, StatusBadge } from '../ui'
import { FlagDialog } from './FlagDialog'
import { areaPath, PersonAvatar, PersonName, reportPath, TimeAgo } from './parts'
import { ReportActions } from './ReportActions'
import { useAccountGate } from './useAccountGate'
import { UserText } from './UserText'
import { useReportActions } from './useReportActions'

export function ReportByline({ report }: { report: Report }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <PersonAvatar id={report.authorId} />
      <div className="min-w-0 leading-5">
        <PersonName id={report.authorId} className="block truncate text-body leading-5" />
        <p className="truncate text-small text-ink-3">
          <Link to={areaPath(report.area)} className="rounded-sm whitespace-nowrap hover:text-primary hover:underline hover:underline-offset-3">{report.area}</Link>, <TimeAgo at={report.createdAt} />
        </p>
      </div>
    </div>
  )
}

export function ReportMenu({ report }: { report: Report }) {
  const navigate = useNavigate()
  const { copyLink, own } = useReportActions(report)
  const gate = useAccountGate()
  const [flagging, setFlagging] = useState(false)
  return (
    <>
    <Menu
      trigger={<IconButton icon={Ellipsis} label={`More options for ${report.title}`} className="-mr-2" />}
      entries={[
        { label: 'Copy link', icon: Link2, onSelect: copyLink },
        { label: `More from ${report.area}`, icon: MapPin, onSelect: () => navigate(areaPath(report.area)) },
        ...(own ? [] : [{ label: 'Ask a moderator to look', icon: Flag, onSelect: () => gate('ask a moderator to look', () => setFlagging(true)) }]),
      ]}
    />
    <FlagDialog open={flagging} onOpenChange={setFlagging} kind="report" targetId={report.id} />
    </>
  )
}

export function ReportFacts({ report }: { report: Report }) {
  const category = useCategory(report.category)
  const Icon = categoryIcon[report.category]
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <SeverityBadge level={report.severity} />
      <StatusBadge status={report.status} />
      <span className="inline-flex items-center gap-1.5 text-small text-ink-2"><Icon size={15} aria-hidden className="text-ink-3" />{category?.label}</span>
    </div>
  )
}

/** The latest word from the department, so nobody has to open the report to know someone is on it. */
function OfficialNote({ report }: { report: Report }) {
  const note = useCommunity((s) => latestOfficial(s.comments, report.id))
  const department = useDepartment(report.departmentId)
  if (!note) return null
  return (
    <Link to={`${reportPath(report.id)}#comments`} className="mt-4 flex gap-3 rounded-md bg-primary-soft p-3 text-small text-ink transition-colors duration-150 hover:bg-hover">
      <Building2 size={17} aria-hidden className="mt-0.5 shrink-0 text-primary-ink" />
      <span className="min-w-0">
        <span className="font-semibold text-primary-ink">{department?.shortName}, <TimeAgo at={note.createdAt} /></span>
        <span className="line-clamp-2">{note.body}</span>
      </span>
    </Link>
  )
}

export function IncidentCard({ report }: { report: Report }) {
  const titleId = `report-${report.id}`
  return (
    <Card padded={false} className="p-4 sm:p-5">
      <article aria-labelledby={titleId}>
        <header className="flex items-center gap-2"><ReportByline report={report} /><ReportMenu report={report} /></header>
        <h2 id={titleId} className="mt-4 mb-2 text-h2">
          <Link to={reportPath(report.id)} className="rounded-sm transition-colors duration-150 hover:text-primary">{report.title}</Link>
        </h2>
        <ReportFacts report={report} />
        <UserText className="mt-3 line-clamp-3 max-w-prose text-body text-ink-2">{report.body}</UserText>
        <MediaGallery media={report.media} title={report.title} className="mt-4" />
        <OfficialNote report={report} />
        <div className="mt-4 -mb-1"><ReportActions report={report} /></div>
      </article>
    </Card>
  )
}
