import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts'

export interface AgreementPoint {
  to: number
  count: number
  category: number | null
  severity: number | null
}
const day = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const pc = (n: number | null) => (n === null ? 'None' : `${Math.round(n * 100)}%`)

function Reading({ active, payload }: TooltipContentProps) {
  const p = payload[0]?.payload as AgreementPoint | undefined
  if (!active || !p) return null
  return <div className="rounded-sm bg-ink px-2.5 py-1.5 text-small text-canvas"><p className="font-semibold">Week to {day(p.to)}</p><p>Problem {pc(p.category)}</p><p>Severity {pc(p.severity)}</p><p>{p.count} reports</p></div>
}

/** How often people kept the AI's answer, week by week. */
export default function AgreementChart({ points }: { points: AgreementPoint[] }) {
  const lowest = Math.min(...points.flatMap((p) => [p.category ?? 1, p.severity ?? 1]))
  const floor = Math.floor(lowest * 10) / 10
  const ticks = Array.from({ length: Math.round((1 - floor) * 10) + 1 }, (_, i) => Math.round((floor + i / 10) * 10) / 10)
  const tick = { fill: 'var(--ink-3)', fontSize: 12 }
  const line = (key: 'category' | 'severity', colour: string) => <Line dataKey={key} type="monotone" stroke={colour} strokeWidth={2} dot={false} activeDot={{ r: 5, fill: colour, stroke: 'var(--surface)', strokeWidth: 2 }} isAnimationActive={false} />
  return (
    <figure>
      <LineChart responsive data={points} title="How often people kept the AI’s answer, each week" margin={{ top: 8, right: 16, bottom: 0, left: 0 }} style={{ width: '100%', height: 210 }}>
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <XAxis dataKey="to" ticks={[points[0]!.to, points[points.length >> 1]!.to, points.at(-1)!.to]} tickFormatter={day} interval={0} tick={tick} tickLine={false} axisLine={false} tickMargin={8} height={28} padding={{ left: 12, right: 12 }} />
        <YAxis domain={[floor, 1]} ticks={ticks} tickFormatter={(n: number) => `${Math.round(n * 100)}%`} tick={tick} tickLine={false} axisLine={false} width={44} />
        <Tooltip content={Reading} cursor={{ stroke: 'var(--line-strong)' }} isAnimationActive={false} />
        {line('category', 'var(--primary)')}
        {line('severity', 'var(--line-strong)')}
      </LineChart>
      <figcaption className="mt-2 flex gap-4 text-small text-ink-2">
        <span className="flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4 rounded-full bg-primary" />Kind of problem</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4 rounded-full bg-line-strong" />How serious</span>
      </figcaption>
    </figure>
  )
}
