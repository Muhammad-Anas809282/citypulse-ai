import { Columns3, Rows3, SearchX, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { DeskGate, useDesk, type Job } from '@/components/department/Desk'
import { JobCard, PriorityMark, StageBadge, TargetClock } from '@/components/department/parts'
import { jobPath } from '@/components/department/paths'
import { plural, stageText } from '@/components/department/words'
import { Reveal } from '@/components/motion/Reveal'
import { PageHeader } from '@/components/PageHeader'
import { Button, Card, DemoTag, EmptyState, SearchInput, Segmented, Select, SeverityBadge, Switch, Table } from '@/components/ui'
import { boardStageOf, boardStages, type BoardStage } from '@/domain/operations'
import { cn } from '@/lib/cn'
import { ease } from '@/lib/motion'

const ANY = 'any'
const emptyColumn: Record<BoardStage, string> = {
  unassigned: 'Every accepted job has an officer.',
  planned: 'No visits are planned.',
  on_site: 'No crew is on site.',
  waiting: 'No repair is waiting for an answer.',
}

function Column({ stage, jobs, className }: { stage: BoardStage; jobs: Job[]; className?: string }) {
  const { label, icon: Icon } = stageText[stage]
  return (
    <section aria-label={label} className={cn('min-w-0 rounded-lg bg-sunken p-2.5', className)}>
      <h2 className="flex items-center gap-2 px-1.5 pt-1 pb-2.5 text-body font-semibold"><Icon size={17} aria-hidden className="text-ink-3" />{label}<span className="tabular ml-auto text-small font-normal text-ink-3">{jobs.length}</span></h2>
      <ul className="grid grid-cols-1 gap-2">
        <AnimatePresence initial={false} mode="popLayout">
          {jobs.map((j) => <motion.li key={j.report.id} layout="position" layoutId={j.report.id} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.28, ease: ease.out }}><JobCard job={j} /></motion.li>)}
        </AnimatePresence>
        {jobs.length === 0 && <li className="px-1.5 pt-1 pb-3 text-small text-ink-3">{emptyColumn[stage]}</li>}
      </ul>
    </section>
  )
}

function List({ jobs }: { jobs: Job[] }) {
  return (
    <Card padded={false} className="p-2">
      <Table
        caption="Work orders"
        rows={jobs}
        rowKey={(j) => j.report.id}
        columns={[
          { key: 'priority', header: 'Priority', cell: (j) => <PriorityMark score={j.priority.score} size="sm" /> },
          { key: 'job', header: 'Job', heads: true, className: 'min-w-64', cell: (j) => <><Link to={jobPath(j.report.id)} className="hit relative rounded-sm font-semibold hover:text-primary">{j.report.title}</Link><span className="tabular block text-small text-ink-3">{j.report.id}, {j.report.area}</span></> },
          { key: 'stage', header: 'Stage', cell: (j) => <StageBadge stage={j.stage} /> },
          { key: 'severity', header: 'Severity', cell: (j) => <SeverityBadge level={j.report.severity} /> },
          { key: 'officer', header: 'Officer', className: 'whitespace-nowrap', cell: (j) => j.officer?.name ?? <span className="text-ink-3">Nobody yet</span> },
          { key: 'target', header: 'Target', cell: (j) => <TargetClock report={j.report} /> },
        ]}
      />
    </Card>
  )
}

function Screen() {
  const { jobs, zones, officers } = useDesk()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [column, setColumn] = useState<BoardStage>('on_site')
  const pick = (key: string, known: string[]) => known.find((k) => k === params.get(key)) ?? ANY
  const view = params.get('view') === 'list' ? 'list' : 'board'
  const zone = pick('zone', zones.map((z) => z.id))
  const officer = pick('officer', officers.map((o) => o.id))
  const late = params.get('late') === '1'
  const change = (key: string, value: string | null) =>
    setParams((p) => { const next = new URLSearchParams(p); if (value && value !== ANY) next.set(key, value); else next.delete(key); return next }, { replace: true, preventScrollReset: true })

  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const all = jobs.filter((j) => boardStageOf(j.stage))
  const rows = all.filter((j) => {
    const text = `${j.report.id} ${j.order?.id ?? ''} ${j.report.title} ${j.report.area} ${j.report.place} ${j.officer?.name ?? ''}`.toLowerCase()
    return (zone === ANY || j.zone?.id === zone) && (officer === ANY || j.order?.officerId === officer) && (!late || j.late) && words.every((w) => text.includes(w))
  })
  const filtered = zone !== ANY || officer !== ANY || late || words.length > 0
  const clear = () => { setQuery(''); setParams(view === 'list' ? { view } : {}, { replace: true, preventScrollReset: true }) }
  const inColumn = (stage: BoardStage) => rows.filter((j) => boardStageOf(j.stage) === stage)
  const lateCount = all.filter((j) => j.late).length
  return (
    <>
      <PageHeader title="Work orders" description={`${plural(all.length, 'job')} from accepted to answered.${lateCount ? ` ${lateCount} ${lateCount === 1 ? 'is' : 'are'} past target.` : ''}`} aside={<div className="flex flex-wrap items-center gap-3"><DemoTag /><Segmented label="View" options={[{ value: 'board', label: 'Board', icon: Columns3 }, { value: 'list', label: 'List', icon: Rows3 }]} value={view} onValueChange={(v) => change('view', v === 'list' ? v : null)} /></div>} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <SearchInput label="Search work orders" placeholder="Number, place or officer" value={query} onValueChange={setQuery} className="w-full sm:w-64" />
        <Select label="Zone" className="w-full sm:w-52" value={zone} onValueChange={(v) => change('zone', v)} options={[{ value: ANY, label: 'Every zone' }, ...zones.map((z) => ({ value: z.id, label: z.name }))]} />
        <Select label="Officer" className="w-full sm:w-52" value={officer} onValueChange={(v) => change('officer', v)} options={[{ value: ANY, label: 'Every officer' }, ...officers.map((o) => ({ value: o.id, label: o.name, detail: o.post }))]} />
        <div className="w-40"><Switch label="Past target" checked={late} onCheckedChange={(on) => change('late', on ? '1' : null)} /></div>
        {filtered && <Button variant="ghost" size="sm" icon={X} onClick={clear}>Clear</Button>}
      </div>
      {!rows.length ? (
        <Card><EmptyState icon={SearchX} title={filtered ? 'No job matches' : 'No work orders yet'} action={filtered ? <Button variant="secondary" onClick={clear}>Clear the filters</Button> : undefined}>{filtered ? 'Try fewer words, or another zone.' : 'Accept a report and its work order appears here.'}</EmptyState></Card>
      ) : view === 'list' ? <Reveal from="below"><List jobs={rows} /></Reveal> : (
        <>
          {/* A phone shows one column at a time. */}
          <div className="-mx-4 mb-4 overflow-x-auto px-4 [scrollbar-width:none] md:hidden">
            <Segmented label="Stage" options={boardStages.map((s) => ({ value: s, label: `${{ unassigned: 'No officer', planned: 'Planned', on_site: 'On site', waiting: 'Waiting' }[s]} ${inColumn(s).length}` }))} value={column} onValueChange={setColumn} />
          </div>
          <Reveal from="below" className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-4">
            {boardStages.map((s) => <Column key={s} stage={s} jobs={inColumn(s)} className={s === column ? undefined : 'max-md:hidden'} />)}
          </Reveal>
        </>
      )}
    </>
  )
}

export default function WorkOrders() {
  return <DeskGate><Screen /></DeskGate>
}
