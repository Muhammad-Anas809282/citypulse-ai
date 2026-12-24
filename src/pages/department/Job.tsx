import { ExternalLink, FileQuestion, MapPinned, Smartphone } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { reportPath } from '@/components/community/parts'
import { UserText } from '@/components/community/UserText'
import { DeskGate, useDesk, type Job } from '@/components/department/Desk'
import { NextStep } from '@/components/department/NextStep'
import { JobFacts, JobTags, PriorityReasons, TargetClock } from '@/components/department/parts'
import { jurisdictionPath, ordersPath } from '@/components/department/paths'
import { RoadNotice } from '@/components/department/RoadNotice'
import { WorkLog } from '@/components/department/WorkLog'
import { MediaGallery } from '@/components/media/MediaGallery'
import { Reveal } from '@/components/motion/Reveal'
import { trackPath } from '@/components/report/paths'
import { Timeline } from '@/components/report/Timeline'
import { Button, Card, CardHeader, DemoTag, EmptyState, Skeleton } from '@/components/ui'
import { isOpen } from '@/domain/community'
import { orderIdFor } from '@/domain/operations'
import { targetText } from '@/domain/report'
import { useCommunity } from '@/store/community'
import { useDirectory } from '@/store/directory'
import { useSession } from '@/store/session'
import { isLive } from '@/lib/mode'

const PinMap = lazy(() => import('@/components/map/PinMap'))

/** Stage control. The person who reported this is signed in to this browser too, so a presenter can answer as them. */
function CitizenSide({ job }: { job: Job }) {
  const { accountId, setRole } = useSession()
  const navigate = useNavigate()
  if (isLive || job.report.authorId !== accountId) return null
  return (
    <Card className="border-dashed border-line-strong bg-transparent">
      <DemoTag>Demo control</DemoTag>
      <p className="mt-3 text-body text-ink-2">You sent this report yourself. See what it looks like from the other side.</p>
      <Button variant="secondary" size="sm" icon={Smartphone} className="mt-3" onClick={() => { setRole('citizen'); navigate(trackPath(job.report.id)) }}>Open it as the citizen</Button>
    </Card>
  )
}

function Workspace({ job }: { job: Job }) {
  const { report } = job
  return (
    <div className="mx-auto max-w-2xl xl:max-w-none">
      <Reveal from="above" className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="max-w-2xl min-w-0">
          <p className="tabular text-small text-ink-3">{orderIdFor(report.id)}</p>
          <h1 className="mt-1 mb-3 text-h1">{report.title}</h1>
          <JobTags job={job} />
          <JobFacts job={job} className="mt-2" />
        </div>
        <div className="flex items-end gap-6">
          <div>{isOpen(report) && <p className="mb-1 text-small text-ink-3">Target {targetText(report.severity)}</p>}<TargetClock report={report} /></div>
          <Button asChild variant="secondary" size="sm" icon={ExternalLink}><Link to={reportPath(report.id)}>Public page</Link></Button>
        </div>
      </Reveal>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="grid min-w-0 grid-cols-1 gap-5">
          <NextStep key={job.stage} job={job} />
          <Card className="sm:p-6"><h2 className="text-h2">What the citizen sent</h2><UserText className="mt-2 max-w-prose text-[1.0625rem] leading-relaxed">{report.body}</UserText><MediaGallery media={report.media} title={report.title} className="mt-4" /></Card>
          <WorkLog job={job} />
        </div>
        <Reveal from="right" stagger className="grid gap-5">
          <CitizenSide job={job} />
          {isOpen(report) && <Card><PriorityReasons priority={job.priority} /></Card>}
          <Card padded={false} className="overflow-hidden">
            <Suspense fallback={<Skeleton className="h-44 rounded-none" />}><PinMap position={report.position} label={`Map showing ${report.place}`} className="h-44 rounded-none border-0" /></Suspense>
            <div className="p-5"><p className="font-semibold">{report.place}</p><p className="text-small text-ink-3">{report.area}{job.zone && `, ${job.zone.name}`}</p><Button asChild size="sm" variant="secondary" icon={MapPinned} className="mt-3"><Link to={jurisdictionPath(report.id)}>See it on your map</Link></Button></div>
          </Card>
          <RoadNotice job={job} />
          <Card><CardHeader title="What the public sees" /><Timeline report={report} brief /></Card>
        </Reveal>
      </div>
    </div>
  )
}

function Screen() {
  const { id = '' } = useParams()
  const { jobs, department } = useDesk()
  const job = jobs.find((j) => j.report.id === id)
  const report = useCommunity((s) => s.reports.find((r) => r.id === id))
  const owner = useDirectory((s) => s.departments.find((d) => d.id === report?.departmentId))
  if (job) return <Workspace key={id} job={job} />
  return (
    <Card>
      <EmptyState heading="h1" icon={FileQuestion} title={report ? `${owner?.shortName} has this report` : 'We could not find that report'} action={<div className="flex flex-wrap justify-center gap-2"><Button asChild><Link to={ordersPath}>Your work orders</Link></Button>{report && <Button asChild variant="secondary"><Link to={reportPath(id)}>Public page</Link></Button>}</div>}>
        {report ? `${department.shortName} cannot change it. You can still read what everyone can see.` : 'Check the number, or open it from your list.'}
      </EmptyState>
    </Card>
  )
}

export default function JobPage() {
  return <DeskGate><Screen /></DeskGate>
}
