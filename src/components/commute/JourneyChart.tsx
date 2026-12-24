import { Bar, BarChart, CartesianGrid, ReferenceLine, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts'
import { formatMinutes, type Journey, type Weekday } from '@/domain/commute'
import { dayName } from './words'

const date = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

function Reading({ active, payload }: TooltipContentProps) {
  const j = payload[0]?.payload as Journey | undefined
  if (!active || !j) return null
  return (
    <div className="rounded-sm bg-ink px-2.5 py-1.5 text-small text-canvas">
      <p className="font-semibold">{formatMinutes(j.minutes)}</p>
      <p>{dayName[new Date(j.startedAt).getDay() as Weekday]}, {date(j.startedAt)}</p>
    </div>
  )
}

/** One bar per trip, oldest first, with the middle trip as a line to compare against. */
export default function JourneyChart({ journeys, typical, label }: { journeys: Journey[]; typical: number; label: string }) {
  const data = [...journeys].sort((a, b) => a.startedAt - b.startedAt)
  const top = Math.ceil((Math.max(...data.map((j) => j.minutes)) * 1.15) / 10) * 10
  const tick = { fill: 'var(--ink-3)', fontSize: 12 }
  const ends = [data[0]!.id, data.at(-1)!.id]
  return (
    <BarChart responsive data={data} title={label} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} style={{ width: '100%', height: 168 }}>
      <CartesianGrid vertical={false} stroke="var(--line)" />
      <XAxis dataKey="id" ticks={ends} interval={0} tick={({ x, y, payload }: { x: number | string; y: number | string; payload: { value: string } }) => <text x={x} y={Number(y) + 6} textAnchor={payload.value === ends[0] ? 'start' : 'end'} dx={payload.value === ends[0] ? -6 : 6} dominantBaseline="hanging" fill={tick.fill} fontSize={tick.fontSize}>{date(data.find((j) => j.id === payload.value)!.startedAt)}</text>} tickLine={false} axisLine={false} height={26} />
      <YAxis domain={[0, top]} ticks={[0, top / 2, top]} tick={tick} tickLine={false} axisLine={false} width={30} />
      <Tooltip content={Reading} cursor={{ fill: 'var(--hover)' }} isAnimationActive={false} />
      <Bar dataKey="minutes" fill="var(--primary)" radius={[4, 4, 0, 0]} maxBarSize={14} isAnimationActive={false} />
      <ReferenceLine y={typical} stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="4 4" />
    </BarChart>
  )
}
