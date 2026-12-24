import { CartesianGrid, Line, LineChart, ReferenceDot, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts'
import { pulseBand, type TrendPoint } from '@/domain/pulse'

const day = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

function Reading({ active, payload }: TooltipContentProps) {
  const point = payload[0]?.payload as TrendPoint | undefined
  if (!active || !point) return null
  return (
    <div className="rounded-sm bg-ink px-2.5 py-1.5 text-small text-canvas">
      <p className="font-semibold">{point.score}, {pulseBand(point.score).label.toLowerCase()}</p>
      <p>{day(point.at)}</p>
    </div>
  )
}

/** Two weeks of scores. Gridlines sit on the band limits, so a crossing line means a new band. */
export default function PulseTrend({ points, label }: { points: TrendPoint[]; label: string }) {
  const last = points.at(-1)
  const floor = Math.min(40, Math.floor(Math.min(...points.map((p) => p.score)) / 20) * 20)
  const ticks = Array.from({ length: (100 - floor) / 20 + 1 }, (_, i) => floor + i * 20)
  const tick = { fill: 'var(--ink-3)', fontSize: 12 }
  return (
    <LineChart responsive data={points} title={label} margin={{ top: 8, right: 18, bottom: 0, left: 0 }} style={{ width: '100%', height: 148 }}>
      <CartesianGrid vertical={false} stroke="var(--line)" />
      <XAxis dataKey="at" type="number" scale="time" domain={['dataMin', 'dataMax']} ticks={[points[0]!.at, points[Math.floor(points.length / 2)]!.at, last!.at]} tickFormatter={(at: number) => (at === last!.at ? 'Now' : day(at))} tick={tick} tickLine={false} axisLine={false} tickMargin={8} height={28} interval={0} />
      <YAxis domain={[floor, 100]} ticks={ticks} tick={tick} tickLine={false} axisLine={false} width={30} />
      <Tooltip content={Reading} cursor={{ stroke: 'var(--line-strong)' }} isAnimationActive={false} />
      <Line dataKey="score" type="monotone" stroke="var(--primary)" strokeWidth={2} dot={false} activeDot={{ r: 5, fill: 'var(--primary)', stroke: 'var(--surface)', strokeWidth: 2 }} isAnimationActive={false} />
      <ReferenceDot x={last!.at} y={last!.score} r={5} fill="var(--primary)" stroke="var(--surface)" strokeWidth={2} />
    </LineChart>
  )
}
