import { Building2, FileQuestion, Map, MapPin } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { Comments } from '@/components/community/Comments'
import { ReportByline, ReportFacts, ReportMenu } from '@/components/community/IncidentCard'
import { CommunityGate, PersonAvatar, reportPath, TimeAgo } from '@/components/community/parts'
import { ReportActions } from '@/components/community/ReportActions'
import { UserText } from '@/components/community/UserText'
import { jobPath } from '@/components/department/paths'
import { mapPath } from '@/components/explorer/paths'
import { MediaGallery } from '@/components/media/MediaGallery'
import { Reveal } from '@/components/motion/Reveal'
import { trackPath } from '@/components/report/paths'
import { Timeline } from '@/components/report/Timeline'
import { Button, Card, CardHeader, DemoTag, EmptyState, SeverityBadge, StatusRing } from '@/components/ui'
import { isPublic, latestOfficial, similarReports } from '@/domain/community'
import { awaitsAuthor, severityMeta, statusMeta } from '@/domain/report'
import type { Report } from '@/domain/types'
import { useCommunity, usePublicReports } from '@/store/community'
import { useDepartment, useOfficial } from '@/store/directory'
import { useSession, useViewerId } from '@/store/session'

function Responsible({ report }: { report: Report }) {
  const department = useDepartment(report.departmentId)
  const viewerId = useViewerId()
  const mine = useOfficial()?.departmentId === report.departmentId
  const note = useCommunity((s) => latestOfficial(s.comments, report.id))
  const step = report.history.findLast((e) => e.by === report.departmentId)
  const heard = Math.max(note?.createdAt ?? 0, step?.at ?? 0)
  return (
    <Card>
      <div className="flex items-center gap-3">
        <StatusRing status={report.status} size={36} />
        <div>
          <h2 className="text-h3">{statusMeta[report.status].label}</h2>
          <p className="text-small text-ink-3">{heard ? <>Last update <TimeAgo at={heard} className="lowercase" /></> : 'No update from the department yet'}</p>
        </div>
      </div>
      <dl className="mt-4 grid gap-3.5 border-t border-line pt-4 text-body">
        <div className="flex gap-3"><Building2 size={18} aria-hidden className="mt-0.5 shrink-0 text-ink-3" /><div><dt className="text-small text-ink-3">Responsible</dt><dd className="font-semibold">{department?.name}</dd></div></div>
        <div className="flex gap-3"><MapPin size={18} aria-hidden className="mt-0.5 shrink-0 text-ink-3" /><div><dt className="text-small text-ink-3">Where</dt><dd className="font-semibold">{report.place}</dd></div></div>
      </dl>
      <div className="mt-4 border-t border-line pt-4"><Timeline report={report} brief /></div>
      {report.authorId === viewerId && <Button asChild variant={awaitsAuthor(report) ? 'primary' : 'secondary'} size="sm" className="mt-4 w-full"><Link to={trackPath(report.id)}>{awaitsAuthor(report) ? 'Is it fixed? Answer now' : 'Track this report'}</Link></Button>}
      {mine && <Button asChild size="sm" className="mt-4 w-full"><Link to={jobPath(report.id)}>Open the work order</Link></Button>}
    </Card>
  )
}

function Confirmations({ report }: { report: Report }) {
  const engagement = useCommunity((s) => s.engagement)
  const known = Object.keys(engagement).filter((id) => engagement[id]!.confirmed.includes(report.id)).slice(0, 5)
  const others = report.confirmCount - known.length
  return (
    <Card>
      <CardHeader title={report.confirmCount === 0 ? 'No confirmations yet' : `${report.confirmCount} ${report.confirmCount === 1 ? 'person' : 'people'} confirmed this`} description={`${report.followerCount} ${report.followerCount === 1 ? 'is' : 'are'} following it.`} className="mb-3" />
      <div className="flex items-center">
        {known.map((id) => <PersonAvatar key={id} id={id} className="-ml-1 ring-2 ring-surface first:ml-0" />)}
        {others > 0 && <span className="tabular ml-2.5 text-small text-ink-2">{known.length ? 'and ' : ''}{others} {known.length ? 'others' : 'neighbours'}</span>}
      </div>
    </Card>
  )
}

function Similar({ report }: { report: Report }) {
  const reports = usePublicReports()
  return (
    <Card>
      <CardHeader title="Nearby or similar" className="mb-1" />
      <ul className="divide-y divide-line">
        {similarReports(report, reports).map((r) => (
          <li key={r.id} className="flex items-start justify-between gap-3 py-3 last:pb-0">
            <div className="min-w-0"><Link to={reportPath(r.id)} className="rounded-sm text-body leading-snug font-semibold hover:text-primary">{r.title}</Link><p className="text-small text-ink-3">{r.area}, <TimeAgo at={r.createdAt} /></p></div>
            <SeverityBadge level={r.severity} />
          </li>
        ))}
      </ul>
    </Card>
  )
}

function IncidentView({ report }: { report: Report }) {
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.querySelector(hash)?.scrollIntoView()
  }, [hash, report.id])
  return (
    <div className="mx-auto grid max-w-2xl grid-cols-1 items-start gap-6 xl:max-w-5xl xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-8">
      <Card padded={false} className="p-4 sm:p-6">
        <Reveal from="above">
          <div className="flex items-center gap-2"><ReportByline report={report} /><ReportMenu report={report} /></div>
          <h1 className="mt-5 mb-3 text-h1">{report.title}</h1>
          <ReportFacts report={report} />
          <p className="mt-2 text-small text-ink-3"><span className="tabular">{report.id}</span>. {severityMeta[report.severity].meaning}</p>
          <UserText className="mt-4 max-w-prose text-[1.0625rem] leading-relaxed text-ink">{report.body}</UserText>
          <Button asChild variant="secondary" size="sm" icon={Map} className="mt-4"><Link to={mapPath(report.id)}>See it on the city map</Link></Button>
        </Reveal>
        <Reveal from="centre"><MediaGallery media={report.media} title={report.title} className="mt-5" /></Reveal>
        <div className="mt-5 mb-6 border-y border-line py-2"><ReportActions report={report} commentsHref="#comments" /></div>
        <Comments report={report} />
      </Card>
      <Reveal from="right" stagger className="grid gap-5">
        <Responsible report={report} />
        <Confirmations report={report} />
        <Similar report={report} />
        <div><DemoTag>Fictional report</DemoTag></div>
      </Reveal>
    </div>
  )
}

export default function Incident() {
  const { id } = useParams()
  const viewerId = useViewerId()
  const admin = useSession((s) => s.role === 'admin')
  const found = useCommunity((s) => s.reports.find((r) => r.id === id))
  const report = found && (admin || isPublic(found, viewerId)) ? found : undefined
  return (
    <CommunityGate>
      {report ? <IncidentView key={report.id} report={report} /> : (
        <Card><EmptyState heading="h1" icon={FileQuestion} title="We could not find that report" action={<Button asChild><Link to="/citizen/feed">Back to the feed</Link></Button>}>It may have been removed, or the link may be incomplete.</EmptyState></Card>
      )}
    </CommunityGate>
  )
}
