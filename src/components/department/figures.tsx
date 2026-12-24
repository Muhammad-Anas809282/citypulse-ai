import { ArrowDown, ArrowUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { hoursText, shareText, type Figures } from '@/domain/performance'
import { severityMeta, targetHours, targetText } from '@/domain/report'
import type { Severity } from '@/domain/types'
import { cn } from '@/lib/cn'
import { Card, severityIcon } from '../ui'
import { plural } from './words'

/** One figure, and how it moved. Green and red say better or worse, never up or down. */
export function Metric({ label, value, change, better, note }: { label: string; value: string; change: string | null; better: boolean; note: string }) {
  const Icon = change?.startsWith('+') ? ArrowUp : ArrowDown
  return (
    <Card>
      <p className="text-small text-ink-2">{label}</p>
      <p className="display-face tabular mt-1 text-[1.625rem] leading-tight tracking-[-0.03em] whitespace-nowrap sm:text-[2rem]">{value}</p>
      <p className="mt-1 text-small text-ink-3">{change && <span className={cn('mr-1.5 inline-flex items-center gap-0.5 font-semibold', better ? 'text-success-ink' : 'text-critical-ink')}><Icon size={13} strokeWidth={2.6} aria-hidden />{change.slice(1)}<span className="sr-only">{better ? ', better' : ', worse'}</span></span>}{note}</p>
    </Card>
  )
}

/** Typical (median) repair time against the target. The mark is the target, so shorter than the mark is good. */
export function AgainstTarget({ rows }: { rows: (Figures & { key: Severity })[] }) {
  const tone: Record<Severity, string> = { low: 'text-low', moderate: 'text-moderate', high: 'text-high', critical: 'text-critical' }
  return (
    <ul className="grid gap-5">
      {rows.map((r) => {
        const Icon = severityIcon[r.key]
        const share = r.fixHours === null ? 0 : r.fixHours / targetHours[r.key]
        return (
          <li key={r.key}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-body"><span className="flex items-center gap-2 font-semibold"><Icon size={16} strokeWidth={2.4} aria-hidden className={tone[r.key]} />{severityMeta[r.key].label}</span><span className="tabular text-small text-ink-2">{hoursText(r.fixHours)}, target {targetText(r.key)}</span></div>
            <div aria-hidden className="relative mt-2 h-3 rounded-full bg-sunken">
              <span className={cn('absolute inset-y-0 left-0 rounded-full', share > 1 ? 'bg-critical' : 'bg-primary')} style={{ width: `${Math.min(100, (share / 1.5) * 100)}%` }} />
              <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${100 / 1.5}%` }} />
            </div>
            <p className="mt-1 text-small text-ink-3">{r.fixed ? `${shareText(r.onTarget)} of ${plural(r.fixed, 'repair')} met the target` : 'No repairs in this period'}</p>
          </li>
        )
      })}
    </ul>
  )
}

export const Num = ({ children }: { children: ReactNode }) => <span className="tabular whitespace-nowrap">{children}</span>

/** The same five figures for whatever each row is. */
export const figureColumns = <T extends Figures>() => [
  { key: 'received', header: 'Came in', cell: (r: T) => <Num>{r.received}</Num> },
  { key: 'fixed', header: 'Fixed', cell: (r: T) => <Num>{r.fixed}</Num> },
  { key: 'time', header: 'Typical time', cell: (r: T) => <Num>{hoursText(r.fixHours)}</Num> },
  { key: 'target', header: 'On target', cell: (r: T) => <Num>{shareText(r.onTarget)}</Num> },
  { key: 'agreed', header: 'Agreed', cell: (r: T) => <Num>{shareText(r.agreed)}</Num> },
]

export function saveCsv(name: string, text: string) {
  // The mark at the start tells Excel this is UTF-8.
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const points = (a: number | null, b: number | null) => {
  const moved = a === null || b === null ? 0 : Math.round((a - b) * 100)
  return moved === 0 ? null : `${moved > 0 ? '+' : '-'}${Math.abs(moved)} ${Math.abs(moved) === 1 ? 'point' : 'points'}`
}
export const ratio = (a: number | null, b: number | null) => (!a || !b || Math.round(((a - b) / b) * 100) === 0 ? null : `${a > b ? '+' : '-'}${Math.abs(Math.round(((a - b) / b) * 100))}%`)
