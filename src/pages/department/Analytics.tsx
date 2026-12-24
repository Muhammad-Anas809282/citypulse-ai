import { Download, Sparkles } from 'lucide-react'
import { lazy, Suspense, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { DeskGate, useDesk, useRecords } from '@/components/department/Desk'
import { AgainstTarget, figureColumns, Metric, points, ratio, saveCsv } from '@/components/department/figures'
import { plural } from '@/components/department/words'
import { Reveal } from '@/components/motion/Reveal'
import { PageHeader } from '@/components/PageHeader'
import { AiTag, Avatar, Button, Card, CardHeader, DemoTag, Segmented, Select, Skeleton, Table } from '@/components/ui'
import { askFindings } from '@/data/ai/readings/findings'
import { figuresOf, groupFigures, hoursText, returnReasons, shareText, spanOf, steps, toCsv, type Figures } from '@/domain/performance'
import { disputeReasons, severityMeta, severityOrder } from '@/domain/report'
import { cn } from '@/lib/cn'
import { isLive } from '@/lib/mode'
import { useReading } from '@/lib/useReading'
import { useDirectory } from '@/store/directory'
import { toast } from '@/store/toast'

const FlowChart = lazy(() => import('@/components/department/charts').then((m) => ({ default: m.FlowChart })))
const TimeChart = lazy(() => import('@/components/department/charts').then((m) => ({ default: m.TimeChart })))

const ANY = 'any'
const ranges = { month: { label: '4 weeks', days: 28, steps: 4 }, quarter: { label: '12 weeks', days: 84, steps: 12 } } as const
type Range = keyof typeof ranges

function Screen() {
  const { department, zones, officers, now } = useDesk()
  const categories = useDirectory((s) => s.categories)
  const { records: all, ready } = useRecords()
  const [params, setParams] = useSearchParams()
  const range: Range = params.get('range') === 'quarter' ? 'quarter' : 'month'
  const zone = zones.find((z) => z.id === params.get('zone'))?.id ?? ANY
  const { days, steps: count, label } = ranges[range]
  const change = (key: string, value: string | null) =>
    setParams((p) => { const next = new URLSearchParams(p); if (value && value !== ANY) next.set(key, value); else next.delete(key); return next }, { replace: true, preventScrollReset: true })

  const data = useMemo(() => {
    const records = zone === ANY ? all : all.filter((r) => r.zoneId === zone)
    const [span, before] = [spanOf(now, days), spanOf(now, days, 1)]
    const own = categories.filter((c) => records.some((r) => r.category === c.id))
    return {
      now: figuresOf(records, span),
      // Twelve weeks is all there is, so the long view has nothing to compare with.
      before: range === 'month' ? figuresOf(records, before) : null,
      weeks: steps(records, now, range === 'month' ? 8 : count, 7),
      levels: groupFigures(records, [...severityOrder].reverse(), (r) => r.severity, span),
      zones: groupFigures(all, zones.map((z) => z.id), (r) => r.zoneId, span),
      problems: groupFigures(records, own.map((c) => c.id), (r) => r.category, span),
      officers: groupFigures(records, officers.map((o) => o.id), (r) => r.officerId, span).filter((o) => o.fixed).sort((a, b) => b.fixed - a.fixed),
      reasons: returnReasons(records, span, disputeReasons),
    }
  }, [all, zone, now, days, range, count, categories, officers, zones])
  const findings = useReading(() => askFindings(zone === ANY ? all : all.filter((r) => r.zoneId === zone), spanOf(now, days), spanOf(now, days, 1), zone === ANY ? zones : []), [all, zone, now, days, zones])

  const { now: f, before: b } = data
  const zoneName = (id: string) => zones.find((z) => z.id === id)?.name ?? id
  const officerOf = (id: string) => officers.find((o) => o.id === id)
  const mostReasons = Math.max(1, ...data.reasons.map((r) => r.count))

  const download = () => {
    const head = ['Came in', 'Fixed', 'Typical hours to accept', 'Typical hours to fix', 'On target %', 'Citizens agreed %', 'Sent back']
    const cells = (x: Figures) => [x.received, x.fixed, x.acceptHours, x.fixHours, x.onTarget === null ? null : x.onTarget * 100, x.agreed === null ? null : x.agreed * 100, x.returned]
    const rows = [
      [`${department.name}, past ${label}${zone === ANY ? '' : `, ${zoneName(zone)}`}.${isLive ? '' : ' Demo data.'}`], [],
      ['Group', 'Name', ...head],
      ['Department', department.shortName, ...cells(f)],
      ...data.zones.map((x) => ['Zone', zoneName(x.key), ...cells(x)]),
      ...data.problems.map((x) => ['Problem', categories.find((c) => c.id === x.key)?.label ?? x.key, ...cells(x)]),
      ...data.levels.map((x) => ['Severity', severityMeta[x.key].label, ...cells(x)]),
      ...data.officers.map((x) => ['Officer', officerOf(x.key)?.name ?? x.key, ...cells(x)]),
    ]
    saveCsv(`citypulse-${department.id}-${range}-${new Date(now).toISOString().slice(0, 10)}.csv`, toCsv(rows))
    toast.success('Report downloaded', 'Open it in Excel or Google Sheets.')
  }

  if (!ready) return <div role="status" aria-label="Counting past work" className="grid gap-5"><Skeleton className="h-9 w-56" /><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-32 rounded-lg" />)}</div><Skeleton className="h-72 rounded-lg" /></div>
  const against = b ? 'on the 4 weeks before' : 'over 12 weeks'
  const chart = <Skeleton className="h-50 w-full" />
  return (
    <>
      <PageHeader title="Analytics" description={`How ${department.shortName} has done over the past ${label}.`} aside={<div className="flex flex-wrap items-center gap-3"><DemoTag>Past jobs are demo data</DemoTag><Button variant="secondary" size="sm" icon={Download} onClick={download}>Download CSV</Button></div>} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented label="Period" options={(Object.keys(ranges) as Range[]).map((r) => ({ value: r, label: ranges[r].label }))} value={range} onValueChange={(v) => change('range', v === 'month' ? null : v)} />
        <Select label="Zone" className="w-full sm:w-56" value={zone} onValueChange={(v) => change('zone', v)} options={[{ value: ANY, label: 'Every zone' }, ...zones.map((z) => ({ value: z.id, label: z.name }))]} />
      </div>
      <Reveal stagger className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Metric label="Typical time to accept" value={hoursText(f.acceptHours)} change={ratio(f.acceptHours, b?.acceptHours ?? null)} better={(f.acceptHours ?? 0) < (b?.acceptHours ?? 0)} note={against} />
        <Metric label="Typical time to fix" value={hoursText(f.fixHours)} change={ratio(f.fixHours, b?.fixHours ?? null)} better={(f.fixHours ?? 0) < (b?.fixHours ?? 0)} note={against} />
        <Metric label="Fixed inside the target" value={shareText(f.onTarget)} change={points(f.onTarget, b?.onTarget ?? null)} better={(f.onTarget ?? 0) > (b?.onTarget ?? 0)} note={against} />
        <Metric label="Citizens who agreed" value={shareText(f.agreed)} change={points(f.agreed, b?.agreed ?? null)} better={(f.agreed ?? 0) > (b?.agreed ?? 0)} note={against} />
      </Reveal>

      {(findings.status === 'error' || Boolean(findings.value?.length)) && (
        <Reveal from="below" className="mt-5">
          <section aria-labelledby="findings" className="rounded-lg bg-ai-soft p-5">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="findings" className="text-h3">What stands out</h2><AiTag>Simulated AI reading</AiTag></div>
            {findings.status === 'error' && <div className="mt-2 flex flex-wrap items-center gap-3"><p className="text-body text-ink-2">{findings.value?.length ? 'The newest reading did not arrive. This is the one before.' : 'The reading did not arrive. The figures below are complete without it.'}</p><Button size="sm" variant="secondary" onClick={findings.retry}>Try again</Button></div>}
            <ul className="mt-3 grid gap-x-8 gap-y-4 md:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">{(findings.value ?? []).map((x) => <li key={x.id}><p className="flex gap-2 text-body leading-snug font-semibold"><Sparkles size={16} aria-hidden className="mt-0.5 shrink-0 text-ai-ink" />{x.title}</p><p className="mt-1 text-small text-ink-2">{x.body}</p></li>)}</ul>
          </section>
        </Reveal>
      )}

      <div className="mt-5 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
        <Reveal from="left"><Card><CardHeader title="In and out" description="Reports that came in and repairs, week by week" /><Suspense fallback={chart}><FlowChart points={data.weeks} label="Reports received and fixed each week" /></Suspense></Card></Reveal>
        <Reveal from="right"><Card><CardHeader title="Time to fix" description="The typical repair of each week. Lower is better" /><Suspense fallback={chart}><TimeChart points={data.weeks} height={226} label="Median repair time each week" /></Suspense></Card></Reveal>
        <Reveal from="left"><Card><CardHeader title="Against the target" description="The upright mark is the target. Shorter bars are better" /><AgainstTarget rows={data.levels} /></Card></Reveal>
        <Reveal from="right" className="grid min-w-0 grid-cols-1 gap-5">
          <Card>
            <CardHeader title="Why citizens sent work back" description={`${plural(f.returned, 'repair')} came back`} />
            <ul className="grid gap-4">
              {data.reasons.map((r) => <li key={r.reason}><p className="flex justify-between gap-4 text-body"><span>{r.reason}</span><span className="tabular font-semibold">{r.count}</span></p><span aria-hidden className="mt-1.5 block h-2 rounded-full bg-sunken"><span className="block h-full rounded-full bg-primary" style={{ width: `${(r.count / mostReasons) * 100}%` }} /></span></li>)}
            </ul>
          </Card>
          <Card><CardHeader title="Kinds of problem" className="mb-2" /><Table caption="Performance by kind of problem" rows={data.problems} rowKey={(r) => r.key} columns={[{ key: 'name', header: 'Problem', className: 'min-w-44', cell: (r) => <span className="font-semibold">{categories.find((c) => c.id === r.key)?.label}</span> }, ...figureColumns<(typeof data.problems)[number]>()]} /></Card>
        </Reveal>
      </div>
      <Reveal from="below" className="mt-5 grid grid-cols-1 gap-5">
        <Card><CardHeader title="Zones" description={`Every ${department.shortName} office, over the past ${label}`} className="mb-2" /><Table caption="Performance by zone" rows={data.zones} rowKey={(r) => r.key} columns={[{ key: 'name', header: 'Zone', className: 'min-w-44', cell: (r) => <span className={cn('font-semibold', r.key === zone && 'text-primary')}>{zoneName(r.key)}</span> }, ...figureColumns<(typeof data.zones)[number]>()]} /></Card>
        <Card><CardHeader title="Officers" description="Hard areas take longer. Read these beside the zones above." className="mb-2" /><Table caption="Performance by officer" rows={data.officers} rowKey={(r) => r.key} columns={[{ key: 'name', header: 'Officer', className: 'min-w-52', cell: (r) => <span className="flex items-center gap-2.5 font-semibold"><Avatar name={officerOf(r.key)?.name ?? ''} size="sm" />{officerOf(r.key)?.name}</span> }, ...figureColumns<(typeof data.officers)[number]>()]} /></Card>
      </Reveal>
    </>
  )
}

export default function Analytics() {
  return <DeskGate><Screen /></DeskGate>
}
