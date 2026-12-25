import { Building2, ExternalLink, FileQuestion, Map, MapPin, ShieldCheck, Timer } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { AccountOnly } from '@/components/community/AccountOnly'
import { ReportFacts } from '@/components/community/IncidentCard'
import { reportPath } from '@/components/community/parts'
import { UserText } from '@/components/community/UserText'
import { appealPath, casePath } from '@/components/admin/paths'
import { signInDemoAdmin } from '@/app/demo'
import { isLive } from '@/lib/mode'
import { jobPath } from '@/components/department/paths'
import { mapPath } from '@/components/explorer/paths'
import { MediaGallery } from '@/components/media/MediaGallery'
import { Reveal } from '@/components/motion/Reveal'
import { trackPath } from '@/components/report/paths'
import { RefusalCard } from '@/components/report/Refusal'
import { ResolutionCard } from '@/components/report/Resolution'
import { Timeline } from '@/components/report/Timeline'
import { AiTag, Button, Card, DemoTag, EmptyState, Skeleton } from '@/components/ui'
import { isHeld, isOpen } from '@/domain/community'
import { severityMeta, targetState, targetText } from '@/domain/report'
import type { Report, TriageField } from '@/domain/types'
import { cn } from '@/lib/cn'
import { duration, useNow } from '@/lib/time'
import { useCommunity } from '@/store/community'
import { useDepartment, useDirectory } from '@/store/directory'
import { usePlatform } from '@/store/platform'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'

const PinMap = lazy(() => import('@/components/map/PinMap'))

function Target({ report }: { report: Report }) {
  const now = useNow()
  const state = targetState(report, now)
  const late = state.kind === 'late'
  const text = state.kind === 'fixed' ? `Fixed in ${duration(state.took)}` : late ? `${duration(state.by)} past the target` : `${duration(state.by)} left`
  return (
    <div className="flex gap-3">
      <Timer size={18} aria-hidden className={cn('mt-0.5 shrink-0', late ? 'text-critical' : 'text-ink-3')} />
      <div><dt className="text-small text-ink-3">Demo target of {targetText(report.severity)}</dt><dd className={cn('font-semibold', late && 'text-critical-ink')}>{text}</dd></div>
    </div>
  )
}

function Details({ report }: { report: Report }) {
  const department = useDepartment(report.departmentId)
  return (
    <Card padded={false} className="overflow-hidden">
      <Suspense fallback={<Skeleton className="h-44 rounded-none" />}><PinMap position={report.position} label={`Map showing ${report.place}`} className="h-44 rounded-none border-0" /></Suspense>
      <dl className="grid gap-3.5 p-5 text-body">
        <div className="flex gap-3"><MapPin size={18} aria-hidden className="mt-0.5 shrink-0 text-ink-3" /><div><dt className="text-small text-ink-3">Where</dt><dd className="font-semibold">{report.place}, {report.area}</dd></div></div>
        <div className="flex gap-3"><Building2 size={18} aria-hidden className="mt-0.5 shrink-0 text-ink-3" /><div><dt className="text-small text-ink-3">Responsible</dt><dd className="font-semibold">{department?.name}</dd></div></div>
        <Target report={report} />
      </dl>
      <div className="px-5 pb-5"><Button asChild variant="secondary" size="sm" icon={Map}><Link to={mapPath(report.id)}>See it on the city map</Link></Button></div>
    </Card>
  )
}

/** What the model said and what the person decided, kept side by side. */
function AiRecord({ report }: { report: Report }) {
  const { categories, departments } = useDirectory()
  const { triage } = report
  if (!triage) return null
  const label = (id: string | null) => categories.find((c) => c.id === id)?.label ?? 'Could not tell'
  const office = (id: string) => departments.find((d) => d.id === id)?.shortName ?? id
  const rows: { field: TriageField; name: string; ai: string; final: string }[] = [
    { field: 'category', name: 'Problem', ai: label(triage.category), final: label(report.category) },
    { field: 'severity', name: 'How serious', ai: severityMeta[triage.severity].label, final: severityMeta[report.severity].label },
    { field: 'department', name: 'Goes to', ai: office(triage.departmentId), final: office(report.departmentId) },
  ]
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-h3">AI suggestion</h2><AiTag /></div>
      <dl className="grid gap-2 text-body">
        {rows.map((r) => {
          const changed = r.ai !== r.final
          return <div key={r.field} className="flex justify-between gap-4"><dt className="text-ink-3">{r.name}</dt><dd className="text-right">{changed ? <><s className="text-ink-3">{r.ai}</s> <strong>{r.final}</strong></> : r.ai}</dd></div>
        })}
      </dl>
      <p className="mt-3 text-small text-ink-3">{triage.corrected.length ? 'You changed what is in bold.' : 'You kept every suggestion.'}</p>
    </Card>
  )
}

function ModeratorSide({ path, appeal }: { path: string; appeal: boolean }) {
  const navigate = useNavigate()
  return (
    <Card className="border-dashed border-line-strong bg-transparent">
      <DemoTag>Demo control</DemoTag>
      <p className="mt-3 text-body text-ink-2">{appeal ? 'Your appeal waits for an administrator. Take their place and answer it yourself.' : 'The AI was not sure about this one, so a moderator reads it first. Take their place and decide.'}</p>
      <Button variant="secondary" size="sm" icon={ShieldCheck} onClick={() => { signInDemoAdmin(); navigate(path) }} className="mt-3">{appeal ? 'Open it as administrator' : 'Open it as moderator'}</Button>
    </Card>
  )
}

/** Stage control. Lets a presenter take the department's desk and work on this very report. */
function DepartmentSide({ report }: { report: Report }) {
  const navigate = useNavigate()
  const department = useDepartment(report.departmentId)
  const official = useDirectory((s) => s.officials.find((o) => o.departmentId === report.departmentId))
  const signInStaff = useSession((s) => s.signInStaff)
  const appeal = usePlatform((s) => s.appeals.find((a) => a.reportId === report.id && !a.decision))
  if (isLive) return null
  if (isHeld(report) || appeal) return <ModeratorSide path={appeal ? appealPath(appeal.id) : casePath(`held-${report.id}`)} appeal={Boolean(appeal)} />
  if (!official || !isOpen(report)) return null
  const open = () => {
    signInStaff(official.id)
    navigate(jobPath(report.id))
    toast.info(`You are now ${official.name}`, `${official.title}, ${department?.shortName}. Switch back from the bottom of the sidebar.`)
  }
  return (
    <Card className="border-dashed border-line-strong bg-transparent">
      <DemoTag>Demo control</DemoTag>
      <p className="mt-3 text-body text-ink-2">See the other side. Take the {department?.shortName} desk and move this report on yourself.</p>
      <Button variant="secondary" size="sm" icon={Building2} onClick={open} className="mt-3">Open it at {department?.shortName}</Button>
    </Card>
  )
}

function Tracking({ report }: { report: Report }) {
  return (
    <div className="mx-auto max-w-2xl xl:max-w-5xl">
      <Reveal from="above" className="mb-6">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="max-w-2xl">
            <p className="tabular text-small text-ink-3">{report.id}</p>
            <h1 className="mt-1 mb-3 text-h1">{report.title}</h1>
            <ReportFacts report={report} />
          </div>
          <Button asChild variant="secondary" size="sm" icon={ExternalLink}><Link to={reportPath(report.id)}>Public page and comments</Link></Button>
        </div>
      </Reveal>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-8">
        <div className="grid min-w-0 gap-5">
          {/* Every new repair is a new question, so an answer begun about the last one is not still open. */}
          <ResolutionCard key={report.history.findLast((e) => e.status === 'resolved')?.id} report={report} />
          <RefusalCard report={report} />
          <Card className="sm:p-6"><h2 className="mb-5 text-h2">Progress</h2><Timeline report={report} evidenceElsewhere /></Card>
          <Card className="sm:p-6"><h2 className="text-h2">What you sent</h2><UserText className="mt-2 max-w-prose text-[1.0625rem] leading-relaxed">{report.body}</UserText><MediaGallery media={report.media} title={report.title} className="mt-4" /></Card>
        </div>
        <Reveal from="right" stagger className="grid gap-5">
          <DepartmentSide report={report} />
          <Details report={report} />
          <AiRecord report={report} />
        </Reveal>
      </div>
    </div>
  )
}

export default function TrackReport() {
  const { id = '' } = useParams()
  const report = useCommunity((s) => s.reports.find((r) => r.id === id))
  return (
    <AccountOnly title="Sign in to track this report" why="Tracking is private to the person who sent the report." path={trackPath(id)}>
      {(viewer) => {
        if (!report) return <Card><EmptyState heading="h1" icon={FileQuestion} title="We could not find that report" action={<Button asChild><Link to="/citizen/reports">Back to my reports</Link></Button>}>Check the number, or open it from your list.</EmptyState></Card>
        // Somebody else's report has a public page instead.
        return report.authorId === viewer.id ? <Tracking key={report.id} report={report} /> : <Navigate to={reportPath(id)} replace />
      }}
    </AccountOnly>
  )
}
