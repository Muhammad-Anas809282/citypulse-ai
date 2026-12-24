import { Bar, BarChart, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts'
import { hoursText, type Figures, type Span } from '@/domain/performance'

export type Step = Span & Figures
const day = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const tick = { fill: 'var(--ink-3)', fontSize: 12 }
const tip = 'rounded-sm bg-ink px-2.5 py-1.5 text-small text-canvas'
/** A round number above the tallest value, so the top gridline is never crossed. */
const roof = (values: number[]) => {
  const most = Math.max(4, ...values)
  const unit = 10 ** Math.floor(Math.log10(most)) / 2
  return Math.ceil(most / unit) * unit
}
/** First, middle and last. More labels would touch on a phone. */
const ends = (points: Step[]) => [points[0]!.to, points[points.length >> 1]!.to, points.at(-1)!.to]

function FlowReading({ active, payload }: TooltipContentProps) {
  const s = payload[0]?.payload as Step | undefined
  if (!active || !s) return null
  const single = s.to - s.from <= 86_400_000
  return <div className={tip}><p className="font-semibold">{single ? day(s.to) : `${day(s.from)} to ${day(s.to)}`}</p><p>{s.received} came in</p><p>{s.fixed} fixed</p></div>
}

/** What came in beside what was fixed. When the petrol bar is shorter, the backlog grows. */
export function FlowChart({ points, label, height = 200 }: { points: Step[]; label: string; height?: number }) {
  return (
    <figure>
      <BarChart responsive data={points} title={label} barGap={2} barCategoryGap="28%" margin={{ top: 8, right: 18, bottom: 0, left: 0 }} style={{ width: '100%', height }}>
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <XAxis dataKey="to" ticks={ends(points)} tickFormatter={day} interval={0} tick={tick} tickLine={false} axisLine={false} tickMargin={8} height={28} />
        <YAxis domain={[0, roof(points.flatMap((p) => [p.received, p.fixed]))]} tickCount={3} allowDecimals={false} tick={tick} tickLine={false} axisLine={false} width={32} />
        <Tooltip content={FlowReading} cursor={{ fill: 'var(--hover)', fillOpacity: 0.5 }} isAnimationActive={false} />
        <Bar dataKey="received" fill="var(--line-strong)" radius={[3, 3, 0, 0]} maxBarSize={16} isAnimationActive={false} />
        <Bar dataKey="fixed" fill="var(--primary)" radius={[3, 3, 0, 0]} maxBarSize={16} isAnimationActive={false} />
      </BarChart>
      <figcaption className="mt-2 flex gap-4 text-small text-ink-2">
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-sm bg-line-strong" />Came in</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-sm bg-primary" />Fixed</span>
      </figcaption>
    </figure>
  )
}

function TimeReading({ active, payload }: TooltipContentProps) {
  const s = payload[0]?.payload as Step | undefined
  if (!active || !s) return null
  return <div className={tip}><p className="font-semibold">{hoursText(s.fixHours)}</p><p>{day(s.from)} to {day(s.to)}</p></div>
}

/** The middle repair time of each step. Lower is better. */
export function TimeChart({ points, label, height = 200 }: { points: Step[]; label: string; height?: number }) {
  const data = points.map((p) => ({ ...p, days: p.fixHours === null ? null : p.fixHours / 24 }))
  const top = Math.max(1, Math.ceil(Math.max(...data.map((d) => d.days ?? 0))))
  return (
    <LineChart responsive data={data} title={label} margin={{ top: 8, right: 14, bottom: 0, left: 0 }} style={{ width: '100%', height }}>
      <CartesianGrid vertical={false} stroke="var(--line)" />
      <XAxis dataKey="to" ticks={ends(points)} tickFormatter={day} interval={0} tick={tick} tickLine={false} axisLine={false} tickMargin={8} height={28} padding={{ left: 10, right: 10 }} />
      <YAxis domain={[0, top]} tickCount={top + 1} allowDecimals={false} tickFormatter={(d: number) => (d === 1 ? '1 day' : `${d} days`)} tick={tick} tickLine={false} axisLine={false} width={48} />
      <Tooltip content={TimeReading} cursor={{ stroke: 'var(--line-strong)' }} isAnimationActive={false} />
      <Line dataKey="days" type="monotone" stroke="var(--primary)" strokeWidth={2} dot={{ r: 3, fill: 'var(--primary)', strokeWidth: 0 }} activeDot={{ r: 5, fill: 'var(--primary)', stroke: 'var(--surface)', strokeWidth: 2 }} connectNulls isAnimationActive={false} />
    </LineChart>
  )
}
