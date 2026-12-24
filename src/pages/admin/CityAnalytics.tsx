import { Download } from 'lucide-react'
import { lazy, Suspense, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { OfficeGate, useCityRecords, useOffice } from '@/components/admin/Office'
import { departmentPath } from '@/components/admin/paths'
import { AgainstTarget, figureColumns, Metric, points, ratio, saveCsv } from '@/components/department/figures'
import { plural } from '@/components/department/words'
import { Reveal } from '@/components/motion/Reveal'
import { PageHeader } from '@/components/PageHeader'
import { Button, Card, CardHeader, DemoTag, Segmented, Select, Skeleton, Table } from '@/components/ui'
import { districtName } from '@/domain/city'
import { figuresOf, groupFigures, hoursText, returnReasons, shareText, spanOf, steps, toCsv, type Figures } from '@/domain/performance'
import { cityPulse, pulseBand, pulseTrend } from '@/domain/pulse'
import { disputeReasons, severityMeta, severityOrder } from '@/domain/report'
import { isLive } from '@/lib/mode'
import { useCity } from '@/store/city'
import { toast } from '@/store/toast'

const FlowChart = lazy(() => import('@/components/department/charts').then((m) => ({ default: m.FlowChart })))
const TimeChart = lazy(() => import('@/components/department/charts').then((m) => ({ default: m.TimeChart })))
const PulseTrend = lazy(() => import('@/components/explorer/PulseTrend'))

const ANY = 'any'
const ranges = { month: { label: '4 weeks', days: 28 }, quarter: { label: '12 weeks', days: 84 } } as const
type Range = keyof typeof ranges

function Screen() {
  const { departments, districts, categories, published, signals, now } = useOffice()
  const { records: all, ready } = useCityRecords()
  const history = useCity((s) => s.pulseHistory)
  const [params, setParams] = useSearchParams()
  const change = (key: string, value: string | null) =>
    setParams((p) => { const next = new URLSearchParams(p); if (value && value !== ANY) next.set(key, value); else next.delete(key); return next }, { replace: true, preventScrollReset: true })
  const range: Range = params.get('range') === 'quarter' ? 'quarter' : 'month'
  const department = departments.find((d) => d.id === params.get('department'))
  const district = districts.find((d) => d.id === params.get('district'))
  const { days, label } = ranges[range]

  const pulse = useMemo(() => cityPulse(published, signals, districts, now), [published, signals, districts, now])
  const trend = useMemo(() => pulseTrend(history, pulse, now, district?.id), [history, pulse, now, district])
  const data = useMemo(() => {
    const here = all.filter((r) => (!department || r.departmentId === department.id) && (!district || r.districtId === district.id))
    const [span, before] = [spanOf(now, days), spanOf(now, days, 1)]
    return {
      now: figuresOf(here, span),
      before: range === 'month' ? figuresOf(here, before) : null,
      weeks: steps(here, now, range === 'month' ? 8 : 12, 7),
      levels: groupFigures(here, [...severityOrder].reverse(), (r) => r.severity, span),
      // Comparisons ignore their own filter, or there would be nothing left to compare.
      departments: groupFigures(all.filter((r) => !district || r.districtId === district.id), departments.map((d) => d.id), (r) => r.departmentId, span).sort((a, b) => (b.onTarget ?? 0) - (a.onTarget ?? 0)),
      districts: groupFigures(all.filter((r) => !department || r.departmentId === department.id), districts.map((d) => d.id), (r) => r.districtId ?? null, span).sort((a, b) => (a.onTarget ?? 1) - (b.onTarget ?? 1)),
      problems: groupFigures(here, categories.map((c) => c.id), (r) => r.category, span).filter((c) => c.received || c.fixed),
      reasons: returnReasons(here, span, disputeReasons),
    }
  }, [all, department, district, now, days, range, departments, districts, categories])
  const { now: f, before: b } = data
  const office = (id: string) => departments.find((d) => d.id === id)?.shortName ?? id
  const placeName = (id: string) => districts.find((d) => d.id === id)?.name ?? id
  const problem = (id: string) => categories.find((c) => c.id === id)?.label ?? id
  const where = [department?.shortName ?? 'Every department', district ? districtName(district) : 'all of Karachi'].join(', ')

  const download = () => {
    const cells = (x: Figures) => [x.received, x.fixed, x.acceptHours, x.fixHours, x.onTarget === null ? null : x.onTarget * 100, x.agreed === null ? null : x.agreed * 100, x.returned]
    saveCsv(`citypulse-city-${range}-${new Date(now).toISOString().slice(0, 10)}.csv`, toCsv([
      [`${where}, past ${label}.${isLive ? '' : ' Demo data.'}`], [],
      ['Group', 'Name', 'Came in', 'Fixed', 'Typical hours to accept', 'Typical hours to fix', 'On target %', 'Citizens agreed %', 'Sent back'],
      ['All', where, ...cells(f)],
      ...data.departments.map((x) => ['Department', office(x.key), ...cells(x)]),
      ...data.districts.map((x) => ['District', placeName(x.key), ...cells(x)]),
      ...data.problems.map((x) => ['Problem', problem(x.key), ...cells(x)]),
      ...data.levels.map((x) => ['Severity', severityMeta[x.key].label, ...cells(x)]),
    ]))
    toast.success('Summary downloaded', 'Open it in Excel or Google Sheets.')
  }

  if (!ready) return <div role="status" aria-label="Counting past work" className="grid gap-5"><Skeleton className="h-9 w-56" /><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-32 rounded-lg" />)}</div><Skeleton className="h-72 rounded-lg" /></div>
  const against = b ? 'on the 4 weeks before' : 'over 12 weeks'
  const chart = <Skeleton className="h-50 w-full" />
  const score = district ? pulse.districts[district.id].score : pulse.score
  return (
    <>
      <PageHeader title="City analytics" description={`${where}, over the past ${label}.`} aside={<div className="flex flex-wrap items-center gap-3"><DemoTag>Past jobs are demo data</DemoTag><Button variant="secondary" size="sm" icon={Download} onClick={download}>Download CSV</Button></div>} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented label="Period" options={(Object.keys(ranges) as Range[]).map((r) => ({ value: r, label: ranges[r].label }))} value={range} onValueChange={(v) => change('range', v === 'month' ? null : v)} />
        <Select label="Department" className="w-full sm:w-56" value={department?.id ?? ANY} onValueChange={(v) => change('department', v)} options={[{ value: ANY, label: 'Every department' }, ...departments.map((d) => ({ value: d.id, label: d.shortName }))]} />
        <Select label="District" className="w-full sm:w-52" value={district?.id ?? ANY} onValueChange={(v) => change('district', v)} options={[{ value: ANY, label: 'All of Karachi' }, ...districts.map((d) => ({ value: d.id, label: districtName(d) }))]} />
      </div>
      <Reveal stagger className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Metric label="Typical time to accept" value={hoursText(f.acceptHours)} change={ratio(f.acceptHours, b?.acceptHours ?? null)} better={(f.acceptHours ?? 0) < (b?.acceptHours ?? 0)} note={against} />
        <Metric label="Typical time to fix" value={hoursText(f.fixHours)} change={ratio(f.fixHours, b?.fixHours ?? null)} better={(f.fixHours ?? 0) < (b?.fixHours ?? 0)} note={against} />
        <Metric label="Fixed inside the target" value={shareText(f.onTarget)} change={points(f.onTarget, b?.onTarget ?? null)} better={(f.onTarget ?? 0) > (b?.onTarget ?? 0)} note={against} />
        <Metric label="Citizens who agreed" value={shareText(f.agreed)} change={points(f.agreed, b?.agreed ?? null)} better={(f.agreed ?? 0) > (b?.agreed ?? 0)} note={against} />
      </Reveal>
      <div className="mt-5 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
        <Reveal from="left"><Card><CardHeader level={2} title="In and out" description="Reports that came in and repairs, week by week" /><Suspense fallback={chart}><FlowChart points={data.weeks} label="Reports received and fixed each week" /></Suspense></Card></Reveal>
        <Reveal from="right"><Card><CardHeader level={2} title="Time to fix" description="The typical repair of each week. Lower is better" /><Suspense fallback={chart}><TimeChart points={data.weeks} height={226} label="Median repair time each week" /></Suspense></Card></Reveal>
        <Reveal from="left"><Card><CardHeader level={2} title="Against the target" description="The upright mark is the target. Shorter bars are better" /><AgainstTarget rows={data.levels} /></Card></Reveal>
        <Reveal from="right" className="grid min-w-0 grid-cols-1 gap-5">
          <Card><CardHeader level={2} title="City Pulse Score" description={`${district ? districtName(district) : 'The whole city'}, last 14 days. ${score} now, ${pulseBand(score).label.toLowerCase()}`} /><Suspense fallback={chart}><PulseTrend points={trend} label="City Pulse Score, last 14 days" /></Suspense></Card>
          <Card><CardHeader level={2} title="Why citizens sent work back" description={`${plural(f.returned, 'repair')} came back`} className="mb-3" /><ul className="grid gap-2 text-body">{data.reasons.map((r) => <li key={r.reason} className="flex justify-between gap-4"><span>{r.reason}</span><span className="tabular font-semibold">{r.count}</span></li>)}</ul></Card>
        </Reveal>
      </div>
      <Reveal from="below" className="mt-5 grid grid-cols-1 gap-5">
        <Card><CardHeader level={2} title="Departments side by side" description="Best on target first. Their work is not alike, so read this with care." className="mb-2" /><Table caption="Performance by department" rows={data.departments} rowKey={(r) => r.key} columns={[{ key: 'name', header: 'Department', className: 'min-w-44', cell: (r) => <Link to={departmentPath(r.key)} className="hit relative rounded-sm font-semibold hover:text-primary">{office(r.key)}</Link> }, ...figureColumns<(typeof data.departments)[number]>()]} /></Card>
        <Card><CardHeader level={2} title="Districts side by side" description="Furthest from target first" className="mb-2" /><Table caption="Performance by district" rows={data.districts} rowKey={(r) => r.key} columns={[{ key: 'name', header: 'District', className: 'min-w-44', cell: (r) => <button type="button" onClick={() => { change('district', r.key); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className="hit relative rounded-sm font-semibold hover:text-primary">{placeName(r.key)}</button> }, ...figureColumns<(typeof data.districts)[number]>()]} /></Card>
        <Card><CardHeader level={2} title="Kinds of problem" className="mb-2" /><Table caption="Performance by kind of problem" rows={data.problems} rowKey={(r) => r.key} columns={[{ key: 'name', header: 'Problem', className: 'min-w-44', cell: (r) => <span className="font-semibold">{problem(r.key)}</span> }, ...figureColumns<(typeof data.problems)[number]>()]} /></Card>
      </Reveal>
    </>
  )
}

export default function CityAnalytics() {
  return <OfficeGate><Screen /></OfficeGate>
}
