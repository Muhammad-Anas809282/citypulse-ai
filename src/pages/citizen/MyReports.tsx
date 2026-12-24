import { ArrowRight, FilePlus2, FileText } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Link, useSearchParams } from 'react-router'
import { AccountOnly } from '@/components/community/AccountOnly'
import { TimeAgo } from '@/components/community/parts'
import { UserText } from '@/components/community/UserText'
import { MediaImage } from '@/components/media/MediaImage'
import { Reveal } from '@/components/motion/Reveal'
import { PageHeader } from '@/components/PageHeader'
import { trackPath, wizardPath } from '@/components/report/paths'
import { StageBar } from '@/components/report/Timeline'
import { Button, Card, CategoryIcon, DemoTag, EmptyState, Segmented, SeverityBadge, StatusBadge } from '@/components/ui'
import { awaitsAuthor, myReports, type MyReportsFilter } from '@/domain/report'
import { draftKey, furthestStep } from '@/domain/reporting'
import type { Citizen, Report } from '@/domain/types'
import { ease } from '@/lib/motion'
import { useCommunity } from '@/store/community'
import { useDepartment } from '@/store/directory'
import { draftStarted, useDraft } from '@/store/draft'

const filters: { value: MyReportsFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'waiting', label: 'Needs you' },
  { value: 'open', label: 'Open' },
  { value: 'closed', label: 'Closed' },
]
const emptyText: Record<MyReportsFilter, { title: string; text: string }> = {
  all: { title: 'You have not reported anything yet', text: 'It takes about a minute. A photo and a sentence are enough.' },
  waiting: { title: 'Nothing needs you', text: 'When a department says a problem is fixed, it waits here for your answer.' },
  open: { title: 'No open reports', text: 'Reports that a department is still working on are listed here.' },
  closed: { title: 'No closed reports', text: 'Reports move here once you agree they are fixed.' },
}

function DraftCard() {
  const draft = useDraft()
  if (!draftStarted(draft)) return null
  return (
    <Reveal from="above" className="mb-5">
      <Card className="flex flex-wrap items-center gap-4 border-dashed border-line-strong">
        {draft.media[0] && <span className="w-20 shrink-0 overflow-hidden rounded-md aspect-8/5"><MediaImage media={draft.media[0]} /></span>}
        <div className="min-w-44 flex-1">
          <h2 className="text-h3">Unfinished report</h2>
          <UserText className="line-clamp-1 text-small text-ink-2">{draft.body.trim() || 'No words yet'}</UserText>
        </div>
        <Button asChild variant="secondary" trailingIcon={ArrowRight}><Link to={wizardPath(furthestStep(draft, draft.checkedKey === draftKey(draft)))}>Carry on</Link></Button>
      </Card>
    </Reveal>
  )
}

function Row({ report }: { report: Report }) {
  const department = useDepartment(report.departmentId)
  const latest = report.history.at(-1)
  const waiting = awaitsAuthor(report)
  const cover = report.media[0]
  return (
    <Card padded={false} className="overflow-hidden">
      <article className="flex items-start gap-4 p-4 sm:p-5">
        <Link to={trackPath(report.id)} tabIndex={-1} aria-hidden className="w-24 shrink-0 overflow-hidden rounded-md aspect-8/5 sm:w-36">
          {cover ? <MediaImage media={cover} /> : <span className="grid size-full place-items-center bg-sunken"><CategoryIcon id={report.category} size="sm" /></span>}
        </Link>
        <div className="min-w-0 flex-1">
          <h2 className="text-h3"><Link to={trackPath(report.id)} className="rounded-sm transition-colors duration-150 hover:text-primary">{report.title}</Link></h2>
          <p className="mt-0.5 text-small text-ink-3"><span className="tabular">{report.id}</span>, {department?.shortName}. Sent <TimeAgo at={report.createdAt} className="lowercase" /></p>
          <div className="mt-3 max-w-md"><StageBar status={report.status} /></div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusBadge status={report.status} /><SeverityBadge level={report.severity} />
            {latest && latest.status !== 'submitted' && <span className="text-small text-ink-3">Updated <TimeAgo at={latest.at} className="lowercase" /></span>}
          </div>
        </div>
      </article>
      {waiting && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-success-soft px-4 py-3 sm:px-5">
          <p className="text-body font-semibold text-success-ink">{department?.shortName} says this is fixed. Do you agree?</p>
          <Button asChild size="sm" trailingIcon={ArrowRight}><Link to={trackPath(report.id)}>Look at the repair</Link></Button>
        </div>
      )}
    </Card>
  )
}

function List({ viewer }: { viewer: Citizen }) {
  const reports = useCommunity((s) => s.reports)
  const [params, setParams] = useSearchParams()
  const filter = filters.find((f) => f.value === params.get('show'))?.value ?? 'all'
  const rows = myReports(reports, viewer.id, filter)
  const count = (f: MyReportsFilter) => myReports(reports, viewer.id, f).length
  const all = count('all')
  const empty = emptyText[filter]
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="My reports" description={all ? `${all} sent, ${count('closed')} closed.${count('waiting') ? ` ${count('waiting')} waiting for your answer.` : ''}` : 'Everything you report is tracked here until it is fixed.'} aside={<div className="flex items-center gap-3"><DemoTag /><Button asChild icon={FilePlus2}><Link to={wizardPath()}>Report an issue</Link></Button></div>} />
      <DraftCard />
      {all > 0 && (
        <div className="-mx-4 mb-5 overflow-x-auto px-4 [scrollbar-width:none]">
          <Segmented label="Show" options={filters.map((f) => ({ ...f, label: `${f.label} ${count(f.value)}` }))} value={filter} onValueChange={(v) => setParams(v === 'all' ? {} : { show: v }, { replace: true, preventScrollReset: true })} />
        </div>
      )}
      {rows.length === 0 ? (
        <Card><EmptyState icon={FileText} title={empty.title} action={filter === 'all' ? <Button asChild icon={FilePlus2}><Link to={wizardPath()}>Report an issue</Link></Button> : undefined}>{empty.text}</EmptyState></Card>
      ) : (
        <Reveal from="below">
          <ul className="grid gap-4">
            <AnimatePresence initial={false} mode="popLayout">
              {rows.map((r) => (
                <motion.li key={r.id} layout="position" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ duration: 0.25, ease: ease.out }}><Row report={r} /></motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </Reveal>
      )}
    </div>
  )
}

export default function MyReports() {
  return <AccountOnly title="Sign in to see your reports" why="Every report you send is tracked here, from the moment it is received to the moment you agree it is fixed." path="/citizen/reports">{(viewer) => <List key={viewer.id} viewer={viewer} />}</AccountOnly>
}
