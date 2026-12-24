import { ArrowLeft, ArrowRight, MapPin, RefreshCw } from 'lucide-react'
import { lazy, Suspense, type ReactNode } from 'react'
import { districtName, levelOf, rank, zoneFor, type District } from '@/domain/city'
import { isOpen } from '@/domain/community'
import { bySeriousness } from '@/domain/explorer'
import type { Insight } from '@/domain/insight'
import { byDistrict, pulseBand, pulseTrend, type Pulse, type TrendPoint } from '@/domain/pulse'
import type { Severity } from '@/domain/types'
import { cn } from '@/lib/cn'
import { useCity } from '@/store/city'
import { useDirectory } from '@/store/directory'
import { Accordion, AiTag, Badge, Button, DemoTag, severityIcon, Skeleton } from '../ui'
import { partText, signalFigure, signalIcon } from './describe'
import { useExplorer } from './Explorer'
import { PlaceRow } from './rows'

const PulseTrend = lazy(() => import('./PulseTrend'))

const bands: { from: number; to: number }[] = [{ from: 0, to: 40 }, { from: 40, to: 60 }, { from: 60, to: 80 }, { from: 80, to: 100 }]
const solid: Record<Severity, string> = { low: 'bg-low', moderate: 'bg-moderate', high: 'bg-high', critical: 'bg-critical' }
const markTone: Record<Severity, string> = { low: 'text-low', moderate: 'text-moderate', high: 'text-high', critical: 'text-critical' }

/** Where the score sits between trouble and good. */
function BandScale({ score }: { score: number }) {
  return (
    <div aria-hidden>
      <div className="relative flex gap-0.5">
        {bands.map(({ from, to }) => {
          const here = pulseBand(from).label === pulseBand(score).label
          return <span key={from} style={{ flexGrow: to - from }} className={cn('h-2 basis-0 rounded-[2px]', here ? solid[pulseBand(from).level] : 'bg-line')} />
        })}
        <span style={{ left: `${score}%` }} className="absolute -top-1 h-4 w-1 -translate-x-1/2 rounded-full bg-ink ring-2 ring-surface transition-[left] duration-300 ease-out" />
      </div>
      <div className="mt-1.5 flex gap-0.5 text-caption text-ink-3">
        {bands.map(({ from, to }) => <span key={from} style={{ flexGrow: to - from }} className={cn('basis-0', pulseBand(from).label === pulseBand(score).label && 'font-semibold text-ink')}>{pulseBand(from).label}</span>)}
      </div>
    </div>
  )
}

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(Number.isInteger(n) ? 0 : 1)}`

function Score({ title, pulse, trend }: { title: string; pulse: Pulse; trend: TrendPoint[] }) {
  const band = pulseBand(pulse.score)
  const change = pulse.score - (trend.at(-2)?.score ?? pulse.score)
  return (
    <section aria-label={title}>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-small font-semibold text-ink-2">{title}</h2>
          <p className="display-face mt-0.5 text-[4rem] leading-none tracking-[-0.04em]">{pulse.score}<span className="ml-1 text-h3 tracking-normal text-ink-3">of 100</span></p>
        </div>
        <Badge tone={band.level} icon={severityIcon[band.level]} className="mb-1.5">{band.label}</Badge>
      </div>
      <p className="mt-3 text-body text-ink-2">{band.meaning} <span className="font-semibold text-ink">{change === 0 ? 'No change since yesterday.' : `${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} since yesterday.`}</span></p>
      <div className="mt-4"><BandScale score={pulse.score} /></div>
      <h3 className="mt-6 mb-2 text-small font-semibold text-ink-2">Last 14 days</h3>
      <Suspense fallback={<Skeleton className="h-37 rounded-md" />}><PulseTrend points={trend} label={`${title}, last 14 days`} /></Suspense>
    </section>
  )
}

/** The sum behind the score, so it never looks like a verdict from nowhere. */
function Reasons({ pulse, city }: { pulse: Pulse; city?: boolean }) {
  const most = Math.max(1, ...pulse.parts.map((p) => Math.abs(p.points)))
  return (
    <section>
      <h3 className="text-h3">What moves the score</h3>
      <ul className="mt-3 grid gap-3">
        {pulse.parts.filter((p) => p.count > 0).map((p) => (
          <li key={p.id}>
            <div className="flex justify-between gap-3 text-body"><span>{partText[p.id].label(p.count)}</span><span className="tabular font-semibold">{signed(p.points)}</span></div>
            <div aria-hidden className="mt-1.5 h-1.5 rounded-full bg-sunken"><div style={{ width: `${(Math.abs(p.points) / most) * 100}%` }} className={cn('h-full rounded-full', p.points > 0 ? 'bg-success' : 'bg-ink-3')} /></div>
          </li>
        ))}
        {pulse.parts.every((p) => p.count === 0) && <li className="text-body text-ink-2">Nothing is pulling this score down.</li>}
      </ul>
      <div className="mt-3">
        <Accordion items={[{ id: 'how', title: 'How it is worked out', content: `Each district starts at 100. It loses points for open reports, repairs past their target and rough conditions such as deep water. More serious problems cost more. Repairs that residents confirm give points back.${city ? ' The city’s score is the average of its seven districts.' : ''} It is simple arithmetic, not AI.` }]} />
      </div>
    </section>
  )
}

function InsightCard({ insight }: { insight: Insight }) {
  const { change, look, toggleLayer, view } = useExplorer()
  const evidence = [insight.reportIds.length && `${insight.reportIds.length} ${insight.reportIds.length === 1 ? 'report' : 'reports'}`, insight.signalIds.length && `${insight.signalIds.length} ${insight.signalIds.length === 1 ? 'reading' : 'readings'}`].filter(Boolean).join(' and ')
  const Icon = severityIcon[insight.level]
  const show = () => {
    // Zones belong to a department, so point the layer at the one this is about.
    const zonesOf = insight.id.startsWith('late-') ? (insight.id.slice(5) as typeof view.zonesOf) : view.zonesOf
    change({ layers: insight.show.layers, when: insight.show.when, zonesOf, selection: null })
    if (insight.show.layers.includes('zones')) toggleLayer('zones', true)
    look(insight.show.points)
  }
  return (
    <li className="py-4 first:pt-3 last:pb-0">
      <h4 className="flex items-start gap-2 text-body leading-snug font-semibold"><Icon size={17} aria-hidden className={cn('mt-0.5 shrink-0', markTone[insight.level])} />{insight.title}</h4>
      <p className="mt-1.5 text-small text-ink-2">{insight.body}</p>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-small text-ink-3">{Math.round(insight.confidence * 100)}% sure, from {evidence}</p>
        <Button variant="secondary" size="sm" icon={MapPin} onClick={show}>Show on map</Button>
      </div>
    </li>
  )
}

function Insights() {
  const { status, items, retry } = useExplorer().insights
  return (
    <section aria-busy={status === 'reading'}>
      <div className="flex items-center justify-between gap-3"><h3 className="text-h3">What the AI notices</h3><AiTag /></div>
      {status === 'error' && <p className="mt-3 text-body text-ink-2">The AI did not answer. The map still works. <Button variant="ghost" size="sm" icon={RefreshCw} onClick={retry}>Try again</Button></p>}
      {status === 'reading' && items.length === 0 && <div role="status" aria-label="The AI is reading the map" className="mt-4 grid gap-3">{[0, 1, 2].map((n) => <Skeleton key={n} className="h-20 rounded-md" />)}</div>}
      {status === 'ready' && items.length === 0 && <p className="mt-3 text-body text-ink-2">Nothing stands out right now.</p>}
      <ul className="divide-y divide-line">{items.map((i) => <InsightCard key={i.id} insight={i} />)}</ul>
    </section>
  )
}

/** What to show when looking at one district: its built-up part, not its empty edges. */
function useDistrictView() {
  const { reports, signals, districts } = useExplorer()
  return (d: District) => [d.label, ...byDistrict(reports, (r) => r.position, districts)(d.id).map((r) => r.position), ...byDistrict(signals, (s) => s.at, districts)(d.id).map((s) => s.at)]
}

function Ranking() {
  const { districts, pulse, select } = useExplorer()
  const viewOf = useDistrictView()
  const rows = [...districts].sort((a, b) => pulse.districts[a.id].score - pulse.districts[b.id].score)
  return (
    <section>
      <h3 className="text-h3">Districts, lowest first</h3>
      <ul className="-mx-2 mt-2">
        {rows.map((d) => {
          const { score } = pulse.districts[d.id]
          const band = pulseBand(score)
          const Icon = severityIcon[band.level]
          return (
            <li key={d.id}>
              <button type="button" onClick={() => select({ kind: 'district', id: d.id }, viewOf(d))} className="group flex min-h-12 w-full items-center gap-3 rounded-md px-2 text-left transition-colors duration-150 hover:bg-hover">
                <Icon size={17} strokeWidth={2.4} aria-hidden className={cn('shrink-0', markTone[band.level])} />
                <span className="min-w-0 flex-1"><span className="block text-body leading-tight font-semibold">{d.name}</span><span className="text-small text-ink-3">{band.label}</span></span>
                <span className="display-face tabular text-[1.125rem]">{score}</span>
                <ArrowRight size={16} aria-hidden className="text-ink-3 transition-transform duration-200 ease-out group-hover:translate-x-0.5" />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function DistrictPulse({ district, trend }: { district: District; trend: TrendPoint[] }) {
  const { pulse, reports, signals, districts, zones, view, select, change, toggleLayer } = useExplorer()
  const departments = useDirectory((s) => s.departments)
  const worstReports = byDistrict(reports.filter(isOpen), (r) => r.position, districts)(district.id).sort(bySeriousness).slice(0, 4)
  const rough = byDistrict(signals, (s) => s.at, districts)(district.id).filter((s) => rank(levelOf(s)) >= 1).sort((a, b) => rank(levelOf(b)) - rank(levelOf(a))).slice(0, 4)
  return (
    <div className="grid gap-7">
      <div>
        <Button variant="ghost" size="sm" icon={ArrowLeft} onClick={() => select(null)} className="-ml-3 mb-2">All of Karachi</Button>
        <Score title={`${districtName(district)} Pulse Score`} pulse={pulse.districts[district.id]} trend={trend} />
      </div>
      <Reasons pulse={pulse.districts[district.id]} />
      {worstReports.length > 0 && (
        <section>
          <h3 className="text-h3">Most serious reports</h3>
          <ul className="-mx-2 mt-1">{worstReports.map((r) => <PlaceRow key={r.id} level={r.severity} title={r.title} detail={r.area} onPress={() => select({ kind: 'report', id: r.id }, [r.position])} />)}</ul>
        </section>
      )}
      {rough.length > 0 && (
        <section>
          <h3 className="text-h3">Conditions now</h3>
          <ul className="-mx-2 mt-1">{rough.map((s) => <PlaceRow key={s.id} level={levelOf(s)} title={s.title} detail={signalFigure(s, 'now')} icon={signalIcon[s.kind]} onPress={() => select({ kind: 'signal', id: s.id }, [s.at])} />)}</ul>
        </section>
      )}
      <section>
        <h3 className="text-h3">Who is responsible here</h3>
        <ul className="-mx-2 mt-1">
          {departments.map((d) => {
            const zone = zoneFor(zones, d.id, district.id)
            return zone && (
              <li key={d.id}>
                <button
                  type="button"
                  aria-pressed={view.layers.includes('zones') && view.zonesOf === d.id}
                  onClick={() => { change({ zonesOf: d.id }); toggleLayer('zones', true) }}
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-2 text-left text-body transition-colors duration-150 hover:bg-hover aria-pressed:bg-primary-soft aria-pressed:text-primary-ink"
                >
                  <span className="font-semibold">{zone.name}</span><MapPin size={16} aria-hidden className="text-ink-3" />
                </button>
              </li>
            )
          })}
        </ul>
        <p className="mt-2 text-small text-ink-3">Press an office to see its boundary.</p>
      </section>
    </div>
  )
}

export function PulsePanel({ notice }: { notice?: ReactNode }) {
  const { pulse, now, selected } = useExplorer()
  const history = useCity((s) => s.pulseHistory)
  if (selected?.kind === 'district') {
    const { district } = selected
    return <DistrictPulse key={district.id} district={district} trend={pulseTrend(history, pulse, now, district.id)} />
  }
  return (
    <div className="grid gap-7">
      <Score title="City Pulse Score" pulse={pulse} trend={pulseTrend(history, pulse, now)} />
      <Insights />
      <Ranking />
      <Reasons pulse={pulse} city />
      <div className="flex flex-wrap items-center gap-2 text-small text-ink-3"><DemoTag />{notice ?? 'Reports are from citizens. Readings and past scores are made up for the demo.'}</div>
    </div>
  )
}
