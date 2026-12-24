import { Check } from 'lucide-react'
import { levelOf, type CitySignal, type When } from '@/domain/city'
import { isOpen } from '@/domain/community'
import { severityMeta, severityOrder, statusMeta } from '@/domain/report'
import type { Report, Severity } from '@/domain/types'
import { cn } from '@/lib/cn'
import { categoryIcon } from '../ui'
import { signalFigure, signalIcon } from './describe'

/**
 * Two families of marker. Solid shapes were sent in by people. Outlined pills were measured by the
 * city. In both, colour says how bad it is and nothing else.
 */

const shape: Record<Severity, string> = {
  low: 'M20 6a14 14 0 1 1 0 28a14 14 0 1 1 0-28z',
  moderate: 'M20 5.5L34.5 20L20 34.5L5.5 20z',
  high: 'M20 6.5L35 32.5H5z',
  critical: 'M14.2 6h11.6L34 14.2v11.6L25.8 34H14.2L6 25.8V14.2z',
}
const fill: Record<Severity, string> = { low: 'fill-low stroke-low', moderate: 'fill-moderate stroke-moderate', high: 'fill-high stroke-high', critical: 'fill-critical stroke-critical' }

export const REPORT_SIZE = 40

export function ReportMarker({ report, selected }: { report: Report; selected?: boolean }) {
  const Icon = categoryIcon[report.category]
  if (!isOpen(report)) {
    return (
      <span className={cn('grid size-full place-items-center', selected && 'scale-125')}>
        <span className="relative grid size-7 place-items-center rounded-full border-2 border-success bg-surface text-ink-2 shadow-card">
          <Icon size={14} aria-hidden />
          <Check size={13} strokeWidth={4} aria-hidden className="absolute -right-1.5 -bottom-1 rounded-full bg-success p-0.5 text-surface" />
        </span>
      </span>
    )
  }
  return (
    <span className={cn('relative grid size-full place-items-center', selected && 'scale-125')}>
      {report.severity === 'critical' && <span aria-hidden className="absolute inset-0 rounded-full bg-critical motion-safe:animate-[ripple_2.2s_var(--ease-out)_infinite] motion-reduce:hidden" />}
      <svg viewBox="0 0 40 40" aria-hidden strokeLinejoin="round" className="absolute inset-0 size-full overflow-visible drop-shadow-sm">
        <path d={shape[report.severity]} strokeWidth={selected ? 12 : 8} className={selected ? 'stroke-primary' : 'stroke-surface'} />
        {selected && <path d={shape[report.severity]} strokeWidth={8} className="stroke-surface" />}
        <path d={shape[report.severity]} strokeWidth={4} className={fill[report.severity]} />
      </svg>
      <Icon size={16} strokeWidth={2.4} aria-hidden className={cn('relative text-surface', report.severity === 'high' && 'translate-y-1')} />
    </span>
  )
}

export const reportLabel = (r: Report) => `${r.title}. ${severityMeta[r.severity].label}, ${statusMeta[r.status].label.toLowerCase()}, ${r.area}`

export const clusterSize = (count: number) => (count < 4 ? 40 : count < 10 ? 46 : 54)

/** Several reports close together. The ring shows how serious they are, worst first. */
export function ClusterMarker({ items }: { items: Report[] }) {
  const size = clusterSize(items.length)
  const radius = size / 2 - 4
  const round = 2 * Math.PI * radius
  const open = items.filter(isOpen)
  const parts = [
    ...[...severityOrder].reverse().map((level) => ({ id: level as string, count: open.filter((r) => r.severity === level).length })),
    { id: 'closed', count: items.length - open.length },
  ].filter((p) => p.count > 0)
  const gap = parts.length > 1 ? 2.5 : 0
  const colour: Record<string, string> = { low: 'stroke-low', moderate: 'stroke-moderate', high: 'stroke-high', critical: 'stroke-critical', closed: 'stroke-success' }
  let start = 0
  return (
    <span className="relative grid size-full place-items-center rounded-full bg-surface shadow-float">
      <svg viewBox={`0 0 ${size} ${size}`} fill="none" strokeWidth={5} aria-hidden className="absolute inset-0 -rotate-90">
        {parts.map((p) => {
          const length = (p.count / items.length) * round
          const offset = start
          start += length
          return <circle key={p.id} cx={size / 2} cy={size / 2} r={radius} strokeDasharray={`${length - gap} ${round}`} strokeDashoffset={-offset} className={colour[p.id]} />
        })}
      </svg>
      <span className="display-face relative text-[1rem] leading-none text-ink">{items.length}</span>
    </span>
  )
}

export function clusterLabel(items: Report[]) {
  const critical = items.filter((r) => r.severity === 'critical' && isOpen(r)).length
  return `${items.length} reports near ${items[0]!.area}${critical ? `, ${critical} critical` : ''}. Zoom in`
}

/** Icon alone when the whole city is in view, icon and figure up close. */
export const signalSize = (s: CitySignal, when: When, detailed: boolean): [number, number] => (detailed ? [36 + signalFigure(s, when).length * 7.2, 30] : [30, 30])

export function SignalMarker({ signal, when, detailed, selected }: { signal: CitySignal; when: When; detailed: boolean; selected?: boolean }) {
  const Icon = signalIcon[signal.kind]
  const level = levelOf(signal, when)
  // A forecast is a model's output, so its edge wears the AI colour. The icon keeps the severity.
  const forecast = when === 'soon' && (signal.kind === 'flood' || signal.kind === 'traffic')
  return (
    <span className={cn('flex size-full items-center justify-center gap-1.5 rounded-md border-2 bg-surface text-small font-bold whitespace-nowrap text-ink shadow-card', `level-${level}`, forecast ? 'border-dashed border-ai' : 'border-(--level)', selected && 'ring-3 ring-primary')}>
      <Icon size={16} strokeWidth={2.4} aria-hidden className="text-(--level)" />
      {detailed && <span className="tabular">{signalFigure(signal, when)}</span>}
    </span>
  )
}
