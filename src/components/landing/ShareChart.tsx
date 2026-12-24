import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts'
import type { Change } from '@/domain/showcase'

type Week = Change['weeks'][number]
const day = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const pc = (share: number | null) => (share === null ? 'None' : `${Math.round(share * 100)}%`)
const tick = { fill: 'var(--ink-3)', fontSize: 13 }

function Reading({ active, payload }: TooltipContentProps) {
  const w = payload[0]?.payload as Week | undefined
  if (!active || !w) return null
  return <div className="rounded-sm bg-ink px-2.5 py-1.5 text-small text-canvas"><p className="font-semibold">{pc(w.onTarget)} on time</p><p>{day(w.from)} to {day(w.to)}</p><p>{w.fixed} fixed</p></div>
}

/** Share of repairs finished inside their target, week by week. A line, not an area, because the axis does not start at zero. */
export default function ShareChart({ weeks }: { weeks: Week[] }) {
  const lowest = Math.min(...weeks.map((w) => w.onTarget ?? 1))
  const floor = Math.max(0, Math.floor(lowest * 10 - 1) / 10)
  const ticks = Array.from({ length: Math.round((0.9 - floor) * 10) + 1 }, (_, i) => Math.round((floor + i / 10) * 10) / 10)
  return (
    <LineChart responsive data={weeks} title="Repairs finished inside their target, each week" margin={{ top: 10, right: 12, bottom: 0, left: 0 }} style={{ width: '100%', height: 320 }}>
      <CartesianGrid vertical={false} stroke="var(--line)" />
      <XAxis dataKey="to" ticks={[weeks[0]!.to, weeks[weeks.length >> 1]!.to, weeks.at(-1)!.to]} tickFormatter={day} interval={0} tick={tick} tickLine={false} axisLine={false} tickMargin={10} height={32} padding={{ left: 14, right: 14 }} />
      <YAxis domain={[floor, 0.9]} ticks={ticks} tickFormatter={(n: number) => pc(n)} tick={tick} tickLine={false} axisLine={false} width={48} />
      <Tooltip content={Reading} cursor={{ stroke: 'var(--line-strong)' }} isAnimationActive={false} />
      <Line dataKey="onTarget" type="monotone" stroke="var(--primary)" strokeWidth={2.5} dot={{ r: 3, fill: 'var(--primary)', strokeWidth: 0 }} activeDot={{ r: 5, fill: 'var(--primary)', stroke: 'var(--surface)', strokeWidth: 2 }} isAnimationActive={false} />
    </LineChart>
  )
}
