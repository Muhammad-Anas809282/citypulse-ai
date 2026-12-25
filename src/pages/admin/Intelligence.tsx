import type { Map as LeafletMap } from 'leaflet'
import { ArrowRight, MapPin, Scale, ShieldQuestion, Sparkles } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { OfficeGate, useOffice } from '@/components/admin/Office'
import { percent, plural } from '@/components/admin/words'
import { reportPath } from '@/components/community/parts'
import { mapPath } from '@/components/explorer/paths'
import { useInsights } from '@/components/explorer/useInsights'
import { lookAt } from '@/components/map/CityMap'
import { Reveal } from '@/components/motion/Reveal'
import { PageHeader } from '@/components/PageHeader'
import { AiTag, Badge, Button, Card, CardHeader, categoryIcon, DemoTag, Segmented, SeverityBadge, SeverityMark, Skeleton, Slider } from '@/components/ui'
import { askForecast } from '@/data/ai/readings/forecast'
import { districtName, type DistrictId } from '@/domain/city'
import { agreement, agreementByWeek, atThreshold, calibration, calibrationGap, findClusters, holdQuality, mixUps, runOf } from '@/domain/intelligence'
import { joined } from '@/domain/performance'
import { cn } from '@/lib/cn'
import { isLive } from '@/lib/mode'
import { useReading } from '@/lib/useReading'
import { afterSaving, saveSettings } from '@/store/admin'
import { usePlatform } from '@/store/platform'
import { toast } from '@/store/toast'

const RiskMap = lazy(() => import('@/components/admin/RiskMap'))
const AgreementChart = lazy(() => import('@/components/admin/AgreementChart'))

/* ---------- What the city looks like to the model ---------- */

function CityView() {
  const { published, signals, districts, departments, categories, now } = useOffice()
  const [chosen, setChosen] = useState<DistrictId | null>(null)
  const [map, setMap] = useState<LeafletMap | null>(null)
  const forecast = useReading(() => askForecast(districts, published, signals), [districts, published, signals])
  const risks = forecast.value ?? []
  const clusters = useMemo(() => findClusters(published, now), [published, now])
  const insights = useInsights({ reports: published, signals, districts, departments, now })
  const name = (id: DistrictId) => districts.find((d) => d.id === id)!
  const label = (id: string) => categories.find((c) => c.id === id)?.label ?? id
  return (
    <>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Suspense fallback={<Skeleton className="h-[26rem] rounded-lg sm:h-[32rem]" />}><RiskMap risks={risks} clusters={clusters} chosen={chosen} onChoose={setChosen} onReady={setMap} /></Suspense>
        <Card>
          <CardHeader level={2} title="The next 24 hours" description="Where the day may be hardest, out of 100" action={<AiTag>Forecast</AiTag>} className="mb-2" />
          {forecast.status === 'reading' && !risks.length && <div role="status" aria-label="Forecasting" className="grid gap-3 py-2">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-14 rounded-md" />)}</div>}
          {forecast.status === 'error' && <div className="py-2"><p className="text-body text-ink-2">{risks.length ? 'The newest forecast did not arrive. This is the one before.' : 'The forecast did not arrive.'}</p><Button size="sm" variant="secondary" className="mt-2" onClick={forecast.retry}>Try again</Button></div>}
          <ol className="-mx-2">
            {risks.map((r) => {
              const on = chosen === r.districtId
              return (
                <li key={r.districtId}>
                  <button type="button" aria-expanded={on} onClick={() => { setChosen(on ? null : r.districtId); if (map && !on) lookAt(map, [name(r.districtId).label, ...published.filter((x) => x.status !== 'confirmed').map((x) => x.position).filter(([lat, lng]) => Math.hypot(lat - name(r.districtId).label[0], lng - name(r.districtId).label[1]) < 0.05)], { closest: 13 }) }} className={cn('w-full rounded-md px-2 py-2.5 text-left transition-colors duration-150 hover:bg-hover', on && 'bg-hover')}>
                    <span className="flex items-center gap-3"><span className="display-face tabular w-9 text-right text-[1.25rem] leading-none">{r.score}</span><span className="min-w-0 flex-1 text-body font-semibold">{districtName(name(r.districtId))}</span><SeverityBadge level={r.level} /></span>
                    <span aria-hidden className="mt-2 ml-12 block h-1.5 overflow-hidden rounded-full bg-sunken"><span className="block h-full rounded-full bg-ai" style={{ width: `${r.score}%` }} /></span>
                    {on ? <ul className="mt-2 ml-12 grid gap-1 text-small text-ink-2">{r.drivers.map((d) => <li key={d}>{d}</li>)}</ul> : <span className="mt-1.5 ml-12 block text-small text-ink-3">{r.drivers[0] ?? 'Nothing stands out'}</span>}
                  </button>
                </li>
              )
            })}
          </ol>
        </Card>
      </div>
      <div className="mt-5 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
        <Reveal from="left">
          <Card>
            <CardHeader level={2} title="Clusters" description="Open reports within 1.5 km of each other. Fixing the cause may close them all." className="mb-1" />
            {clusters.length === 0 ? <p className="py-3 text-body text-ink-2">No cluster right now.</p> : (
              <ul className="divide-y divide-line">
                {clusters.map((c) => {
                  const Icon = categoryIcon[c.category]
                  return (
                    <li key={c.id} className="py-4 last:pb-0">
                      <div className="flex flex-wrap items-center gap-2"><SeverityBadge level={c.level} /><Badge icon={Icon}>{c.mixed ? 'Several kinds' : label(c.category)}</Badge>{c.fresh > 0 && <span className="text-small text-ink-3">{c.fresh} new today</span>}</div>
                      <h3 className="mt-2 text-h3">{plural(c.reports.length, 'report')} near {c.reports[0]!.area}</h3>
                      <p className="mt-0.5 text-small text-ink-3">{plural(c.people, 'person has', 'people have')} confirmed them</p>
                      <ul className="mt-2 grid gap-1">{c.reports.slice(0, 4).map((r) => <li key={r.id}><Link to={reportPath(r.id)} className="rounded-sm text-body text-ink-2 hover:text-primary">{r.title}</Link></li>)}</ul>
                      <Button size="sm" variant="secondary" icon={MapPin} className="mt-3" onClick={() => { if (!map) return; map.getContainer().scrollIntoView({ block: 'center', behavior: 'smooth' }); lookAt(map, c.reports.map((r) => r.position), { closest: 14 }) }}>Show on map</Button>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </Reveal>
        <Reveal from="right">
          <Card>
            <CardHeader level={2} title="What the AI notices" description="Patterns across reports and readings" action={<AiTag />} className="mb-1" />
            {insights.status === 'reading' && !insights.items.length ? <div role="status" aria-label="Reading the city" className="grid gap-3 py-2">{[1, 2, 3].map((n) => <Skeleton key={n} className="h-16 rounded-md" />)}</div>
              : insights.status === 'error' ? <div className="py-2"><p className="text-body text-ink-2">The reading did not arrive.</p><Button size="sm" variant="secondary" className="mt-2" onClick={insights.retry}>Try again</Button></div>
              : (
                <ul className="divide-y divide-line">
                  {insights.items.map((i) => (
                    <li key={i.id} className="flex gap-3 py-4 last:pb-0"><SeverityMark level={i.level} /><div className="min-w-0"><h3 className="text-body leading-snug font-semibold">{i.title}</h3><p className="mt-0.5 text-small text-ink-2">{i.body}</p><p className="mt-1.5 flex flex-wrap gap-x-3 text-small"><span className="text-ink-3">{Math.round(i.confidence * 100)}% sure</span>{i.reportIds[0] && <Link to={mapPath(i.reportIds[0])} className="rounded-sm font-semibold text-primary underline-offset-3 hover:underline">See it on the city map</Link>}</p></div></li>
                  ))}
                </ul>
              )}
          </Card>
        </Reveal>
      </div>
    </>
  )
}

/* ---------- How good the model is ---------- */

function Figure({ label, value, note }: { label: string; value: string; note: string }) {
  return <Card><p className="text-small text-ink-2">{label}</p><p className="display-face tabular mt-1 text-[2rem] leading-tight tracking-[-0.03em]">{value}</p><p className="mt-1 text-small text-ink-3">{note}</p></Card>
}

function ModelView() {
  const { published, reports, categories, now } = useOffice()
  const { runs: past, runsLoaded, loadRuns, settings } = usePlatform()
  useEffect(() => {
    void loadRuns()
  }, [loadRuns])
  const runs = useMemo(() => joined(past, reports.flatMap((r) => (published.includes(r) ? (runOf(r) ?? []) : []))), [past, reports, published])
  const [sure, setSure] = useState(settings.sure)
  const view = useMemo(() => {
    const month = runs.filter((r) => r.at > now - 28 * 86_400_000)
    const buckets = calibration(runs)
    return { month, weeks: agreementByWeek(runs, now, 12), buckets, gap: calibrationGap(buckets), wrong: mixUps(runs), held: holdQuality(runs), category: agreement(month, 'category'), severity: agreement(month, 'severity') }
  }, [runs, now])
  if (!runsLoaded) return <div role="status" aria-label="Counting past answers" className="grid gap-5"><div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-28 rounded-lg" />)}</div><Skeleton className="h-72 rounded-lg" /></div>
  const label = (id: string) => categories.find((c) => c.id === id)?.label ?? id
  const { asked, caught } = atThreshold(view.month, sure)
  const most = Math.max(1, ...view.wrong.map((w) => w.count))
  const useIt = () => {
    if (saveSettings({ sure }, { label: 'AI asks a person below', before: percent(settings.sure), after: percent(sure) })) afterSaving(() => toast.success('Saved', `From now on a person checks anything the AI is less than ${percent(sure)} sure about.`))
  }
  return (
    <>
      <Reveal stagger className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Figure label="Problem named right" value={percent(view.category)} note={`${plural(view.month.length, 'report')} in 4 weeks`} />
        <Figure label="Severity kept" value={percent(view.severity)} note="People changed the rest" />
        <Figure label="Gap in its confidence" value={`${Math.round((view.gap ?? 0) * 100)} points`} note="Between how sure it is and how right" />
        <Figure label="Asked a person" value={String(view.held.held)} note={`${view.held.refused} were not city problems`} />
      </Reveal>
      <div className="mt-5 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
        <Reveal from="left"><Card><CardHeader level={2} title="Is it getting better?" description="How often people kept its answer, week by week" /><Suspense fallback={<Skeleton className="h-52 w-full" />}><AgreementChart points={view.weeks} /></Suspense></Card></Reveal>
        <Reveal from="right">
          <Card>
            <CardHeader level={2} title="Does it know when it is unsure?" description="The bar is how often it was right. The mark is how sure it said it was." />
            <ul className="grid gap-3.5">
              {view.buckets.map((b) => (
                <li key={b.from}>
                  <p className="flex justify-between gap-4 text-small"><span className="text-ink-2">Said {Math.round(b.from * 100)} to {Math.round(b.to * 100)}% sure<span className="text-ink-3">, {b.count}</span></span><span className="tabular font-semibold">Right {percent(b.right)}</span></p>
                  <span aria-hidden className="relative mt-1.5 block h-2.5 rounded-full bg-sunken"><span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${b.right * 100}%` }} /><span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${b.said * 100}%` }} /></span>
                </li>
              ))}
            </ul>
          </Card>
        </Reveal>
        <Reveal from="left">
          <Card>
            <CardHeader level={2} title="What it mixes up" description="The most common wrong answers in 12 weeks" />
            <ul className="grid gap-4">
              {view.wrong.map((w) => <li key={`${w.said}${w.meant}`}><p className="flex flex-wrap items-center justify-between gap-x-4 text-body"><span className="flex flex-wrap items-center gap-x-2"><span className="text-ink-2">{label(w.said)}</span><ArrowRight size={15} aria-label="was really" className="text-ink-3" /><span className="font-semibold">{label(w.meant)}</span></span><span className="tabular font-semibold">{w.count}</span></p><span aria-hidden className="mt-1.5 block h-2 rounded-full bg-sunken"><span className="block h-full rounded-full bg-primary" style={{ width: `${(w.count / most) * 100}%` }} /></span></li>)}
            </ul>
          </Card>
        </Reveal>
        <Reveal from="right">
          <Card>
            <CardHeader level={2} title="When should it ask a person?" description="Tried on the reports of the past 4 weeks" />
            <p className="display-face tabular text-[1.75rem] leading-none">Below {percent(sure)}</p>
            <div className="mt-3"><Slider label="Ask a person below" min={40} max={95} step={5} mark={Math.round(settings.sure * 100)} value={Math.round(sure * 100)} text={`${percent(sure)} sure`} onValueChange={(v) => setSure(v / 100)} /></div>
            <dl className="mt-4 grid gap-3 text-body sm:grid-cols-2">
              <div className="rounded-md bg-sunken p-3.5"><dt className="flex items-center gap-1.5 text-small text-ink-2"><ShieldQuestion size={15} aria-hidden />A person reads</dt><dd className="display-face tabular mt-1 text-[1.375rem]">{percent(asked)}</dd><dd className="text-small text-ink-3">of new reports</dd></div>
              <div className="rounded-md bg-sunken p-3.5"><dt className="flex items-center gap-1.5 text-small text-ink-2"><Scale size={15} aria-hidden />They would catch</dt><dd className="display-face tabular mt-1 text-[1.375rem]">{percent(caught)}</dd><dd className="text-small text-ink-3">of its wrong answers</dd></div>
            </dl>
            <Button size="sm" className="mt-4" disabled={sure === settings.sure} onClick={useIt}>{sure === settings.sure ? 'This is the setting now' : 'Use this from now on'}</Button>
          </Card>
        </Reveal>
      </div>
    </>
  )
}

function Screen() {
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'model' ? 'model' : 'city'
  return (
    <>
      <PageHeader title="AI intelligence" description={view === 'city' ? 'What the reports say when they are read together.' : 'How often people agree with the AI, and where it goes wrong.'} aside={<div className="flex flex-wrap items-center gap-3"><DemoTag />{!isLive && <AiTag>All AI here is simulated</AiTag>}</div>} />
      <div className="mb-5"><Segmented label="View" options={[{ value: 'city', label: 'The city', icon: MapPin }, { value: 'model', label: 'The model', icon: Sparkles }]} value={view} onValueChange={(v) => setParams(v === 'model' ? { view: v } : {}, { replace: true, preventScrollReset: true })} /></div>
      {view === 'city' ? <CityView /> : <ModelView />}
    </>
  )
}

export default function Intelligence() {
  return <OfficeGate><Screen /></OfficeGate>
}
