import { ArrowRight, MapPin, UserRoundX } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { DeskGate, useDesk, useRecords, type Job } from '@/components/department/Desk'
import { StageBadge, TargetClock } from '@/components/department/parts'
import { jobPath, ordersPath } from '@/components/department/paths'
import { plural } from '@/components/department/words'
import { Reveal } from '@/components/motion/Reveal'
import { PageHeader } from '@/components/PageHeader'
import { Avatar, Badge, Button, Card, categoryIcon, DemoTag, Drawer, EmptyState, Segmented, Select, Skeleton, Switch } from '@/components/ui'
import { loadOf, type Officer } from '@/domain/operations'
import { figuresOf, hoursText, shareText, spanOf, type Figures } from '@/domain/performance'
import { cn } from '@/lib/cn'
import { useLast } from '@/lib/useLast'
import { useDirectory } from '@/store/directory'
import { useOperations } from '@/store/operations'

type Show = 'all' | 'free' | 'busy' | 'off'
const ANY = 'any'

/** One block per job an officer can carry. Filled blocks are taken. */
function Load({ load, capacity, onShift }: { load: number; capacity: number; onShift: boolean }) {
  return (
    <div>
      <p className="flex justify-between gap-3 text-small"><span className="text-ink-2">{load ? `${load} of ${capacity} jobs` : onShift ? 'Free now' : 'No jobs'}</span>{load > capacity && <span className="font-semibold text-critical-ink">Over capacity</span>}</p>
      <span aria-hidden className="mt-1.5 flex gap-1">{Array.from({ length: Math.max(capacity, load) }, (_, i) => <span key={i} className={cn('h-2 flex-1 rounded-full', i < load ? (i < capacity ? 'bg-primary' : 'bg-critical') : 'bg-line')} />)}</span>
    </div>
  )
}

function OfficerCard({ officer, load, current, figures, onOpen }: { officer: Officer; load: number; current?: Job; figures: Figures | null; onOpen: () => void }) {
  const zone = useDesk().zones.find((z) => z.id === officer.zoneId)
  return (
    <Card interactive className="group relative flex h-full flex-col">
      <div className="flex items-start gap-3">
        <Avatar name={officer.name} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="text-h3"><button type="button" onClick={onOpen} className="text-left outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus">{officer.name}</button></h2>
          <p className="text-small text-ink-3">{officer.post}</p>
        </div>
        <Badge tone={officer.onShift ? 'success' : 'neutral'}>{officer.onShift ? 'On shift' : 'Off shift'}</Badge>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-small text-ink-2"><MapPin size={14} aria-hidden className="text-ink-3" />{zone?.name}</p>
      <p className="mt-1 mb-4 line-clamp-1 text-small text-ink-2">{current ? <>Now: <span className="font-semibold text-ink">{current.report.title}</span></> : 'Nothing in hand'}</p>
      <div className="mt-auto"><Load load={load} capacity={officer.capacity} onShift={officer.onShift} /></div>
      <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-small">
        {[['Fixed', figures && String(figures.fixed)], ['Typical time', figures && hoursText(figures.fixHours)], ['Agreed', figures && shareText(figures.agreed)]].map(([label, value]) => <div key={label}><dt className="text-ink-3">{label}</dt><dd className="tabular font-semibold">{value ?? <Skeleton className="mt-1 h-3.5 w-10" />}</dd></div>)}
      </dl>
    </Card>
  )
}

function Details({ officer, jobs, figures }: { officer: Officer; jobs: Job[]; figures: Figures | null }) {
  const setShift = useOperations((s) => s.setShift)
  const categories = useDirectory((s) => s.categories)
  const zone = useDesk().zones.find((z) => z.id === officer.zoneId)
  const facts = [['Home zone', zone?.name], ['Fixed in 4 weeks', figures && String(figures.fixed)], ['Typical repair time', figures && hoursText(figures.fixHours)], ['Inside the target', figures && shareText(figures.onTarget)], ['Citizens who agreed', figures && shareText(figures.agreed)]]
  return (
    <div className="grid gap-6 pb-8">
      <div>
        <div className="border-y border-line"><Switch label="On shift" detail={officer.onShift ? 'Can be given new jobs' : 'Hidden from new assignments. Current jobs stay.'} checked={officer.onShift} onCheckedChange={(on) => setShift(officer.id, on)} /></div>
        <ul className="mt-4 flex flex-wrap gap-1.5">{officer.skills.map((s) => <li key={s}><Badge icon={categoryIcon[s]}>{categories.find((c) => c.id === s)?.label}</Badge></li>)}</ul>
      </div>
      <section>
        <h3 className="text-h3">Jobs in hand</h3>
        {jobs.length ? (
          <ul className="mt-1 divide-y divide-line">
            {jobs.map((j) => (
              <li key={j.report.id} className="flex items-start justify-between gap-4 py-3">
                <div className="min-w-0"><Link to={jobPath(j.report.id)} className="rounded-sm text-body leading-snug font-semibold hover:text-primary">{j.report.title}</Link><p className="mb-1.5 text-small text-ink-3">{j.report.area}</p><StageBadge stage={j.stage} /></div>
                <TargetClock report={j.report} className="shrink-0" />
              </li>
            ))}
          </ul>
        ) : <p className="mt-1 text-body text-ink-2">Nothing in hand. Give them a job from the queue or a work order.</p>}
      </section>
      <section>
        <h3 className="text-h3">How they are doing</h3>
        <dl className="mt-2 grid gap-2 text-body">{facts.map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="text-ink-3">{label}</dt><dd className="tabular font-semibold">{value ?? '...'}</dd></div>)}</dl>
        <div className="mt-4"><DemoTag>Past jobs are demo data</DemoTag></div>
      </section>
      <Button asChild variant="secondary" trailingIcon={ArrowRight}><Link to={`${ordersPath}?officer=${officer.id}`}>All their work orders</Link></Button>
    </div>
  )
}

function Screen() {
  const { officers, zones, jobs, department, now } = useDesk()
  const { records, ready } = useRecords()
  const [params, setParams] = useSearchParams()
  const change = (key: string, value: string | null) =>
    setParams((p) => { const next = new URLSearchParams(p); if (value && value !== ANY && value !== 'all') next.set(key, value); else next.delete(key); return next }, { replace: true, preventScrollReset: true })
  const show = (['free', 'busy', 'off'] as const).find((s) => s === params.get('show')) ?? 'all'
  const zone = zones.find((z) => z.id === params.get('zone'))?.id ?? ANY
  const loads = useMemo(() => new Map(officers.map((o) => [o.id, loadOf(o.id, jobs)])), [officers, jobs])
  const figures = useMemo(() => new Map(officers.map((o) => [o.id, ready ? figuresOf(records.filter((r) => r.officerId === o.id), spanOf(now, 28)) : null])), [officers, records, ready, now])
  const load = (o: Officer) => loads.get(o.id) ?? 0
  const free = (o: Officer) => o.onShift && load(o) < o.capacity
  const is: Record<Show, (o: Officer) => boolean> = { all: () => true, free, busy: (o) => o.onShift && !free(o), off: (o) => !o.onShift }
  const rows = officers.filter((o) => is[show](o) && (zone === ANY || o.zoneId === zone)).sort((a, b) => Number(b.onShift) - Number(a.onShift) || load(b) - load(a) || a.name.localeCompare(b.name))
  const inHand = (id: string) => jobs.filter((j) => j.order?.officerId === id && (j.stage === 'planned' || j.stage === 'on_site'))
  const open = officers.find((o) => o.id === params.get('officer'))
  const panel = useLast(open)
  const labels: Record<Show, string> = { all: 'All', free: 'Has room', busy: 'Full', off: 'Off shift' }
  return (
    <>
      <PageHeader title="Field officers" description={`${officers.filter((o) => o.onShift).length} on shift for ${department.shortName}, with ${plural([...loads.values()].reduce((a, b) => a + b, 0), 'job')} in hand.`} aside={<DemoTag>Fictional staff</DemoTag>} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0"><Segmented label="Show" options={(Object.keys(labels) as Show[]).map((s) => ({ value: s, label: `${labels[s]} ${officers.filter(is[s]).length}` }))} value={show} onValueChange={(v) => change('show', v)} /></div>
        <Select label="Zone" className="w-full sm:w-56" value={zone} onValueChange={(v) => change('zone', v)} options={[{ value: ANY, label: 'Every zone' }, ...zones.map((z) => ({ value: z.id, label: z.name }))]} />
      </div>
      {rows.length ? (
        <Reveal stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((o) => <OfficerCard key={o.id} officer={o} load={load(o)} current={inHand(o.id)[0]} figures={figures.get(o.id) ?? null} onOpen={() => change('officer', o.id)} />)}
        </Reveal>
      ) : <Card><EmptyState icon={UserRoundX} title="Nobody matches" action={<Button variant="secondary" onClick={() => setParams({}, { replace: true })}>Show everyone</Button>}>Try another zone, or show officers who are off shift.</EmptyState></Card>}
      <Drawer open={Boolean(open)} onOpenChange={(on) => !on && change('officer', null)} title={panel?.name ?? ''} description={panel?.post}>
        {panel && <Details officer={panel} jobs={inHand(panel.id)} figures={figures.get(panel.id) ?? null} />}
      </Drawer>
    </>
  )
}

export default function Officers() {
  return <DeskGate><Screen /></DeskGate>
}
