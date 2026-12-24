import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import type { DistrictId } from '@/domain/city'
import { isOpen } from '@/domain/community'
import { cityPulse, pulseBand } from '@/domain/pulse'
import { cn } from '@/lib/cn'
import { ease } from '@/lib/motion'
import { useNow } from '@/lib/time'
import { useCity } from '@/store/city'
import { usePublicReports } from '@/store/community'
import { ConfirmButton } from '../community/ReportActions'
import { reportPath } from '../community/parts'
import { partText } from '../explorer/describe'
import { Reveal } from '../motion/Reveal'
import { MediaImage } from '../media/MediaImage'
import { DemoTag, SeverityBadge, severityIcon, Skeleton } from '../ui'
import { Column, EnterLink, Part, PartTitle } from './parts'
import { TryTheAi } from './TryTheAi'

/** Everyone who confirmed the same problem, as one dot each, gathered under one report. */
function Together() {
  const reports = usePublicReports()
  const report = useMemo(() => [...reports].filter((r) => isOpen(r) && r.media.length).sort((a, b) => b.confirmCount - a.confirmCount)[0], [reports])
  if (!report) return <Skeleton className="h-96 rounded-xl" />
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface">
      <div className="h-44 shrink-0 sm:h-52"><MediaImage media={report.media[0]!} /></div>
      <div className="flex flex-1 flex-col p-5 sm:p-7">
        <h3 className="text-h1">{report.confirmCount} people, one report</h3>
        <p className="mt-2.5 max-w-md text-body text-ink-2">When a neighbour has already reported it, you add your voice to theirs. Every confirmation moves it up the department’s list.</p>
        <motion.ul aria-hidden className="mt-6 flex flex-wrap gap-[5px]" initial="off" whileInView="on" viewport={{ once: true, margin: '-60px' }} transition={{ staggerChildren: 0.006 }}>
          {Array.from({ length: Math.min(240, report.confirmCount) }, (_, i) => <motion.li key={i} variants={{ off: { opacity: 0, scale: 0.4 }, on: { opacity: 1, scale: 1, transition: { duration: 0.25 } } }} className="size-2.5 rounded-full bg-primary" />)}
        </motion.ul>
        <div className="mt-auto pt-7"><div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line pt-5">
          <div className="min-w-0 flex-1"><EnterLink to={reportPath(report.id)} className="text-body leading-snug font-semibold hover:text-primary">{report.title}</EnterLink><div className="mt-1"><SeverityBadge level={report.severity} /></div></div>
          <ConfirmButton report={report} />
        </div></div>
      </div>
    </article>
  )
}

const signed = (points: number) => `${points > 0 ? '+' : '−'}${Math.abs(Math.round(points))}`
const tone = { low: 'text-low', moderate: 'text-moderate', high: 'text-high', critical: 'text-critical' } as const
const fill = { low: 'bg-low', moderate: 'bg-moderate', high: 'bg-high', critical: 'bg-critical' } as const

/** The City Pulse Score with its sum shown. */
function Scores() {
  const now = useNow()
  const reports = usePublicReports()
  const { districts, signals, status, load } = useCity()
  useEffect(() => {
    void load()
  }, [load])
  const pulse = useMemo(() => cityPulse(reports, signals, districts, now), [reports, signals, districts, now])
  const [open, setOpen] = useState<DistrictId | null>(null)
  if (status !== 'ready') return <Skeleton className="h-96 rounded-xl" />
  const rows = [...districts].sort((a, b) => pulse.districts[a.id].score - pulse.districts[b.id].score)
  const shown = open ?? rows[0]!.id
  const own = pulse.districts[shown]
  return (
    <article className="flex h-full flex-col rounded-xl border border-line bg-surface p-5 sm:p-7">
      <div className="flex items-start justify-between gap-4"><h3 className="text-h1">A score you can check</h3><DemoTag /></div>
      <p className="mt-2.5 max-w-lg text-body text-ink-2">Each district starts at 100 and loses points for open problems, late repairs and bad conditions. It is a sum, not AI, so anyone can follow it.</p>
      <ul className="mt-6 grid gap-1">
        {rows.map((d) => {
          const { score } = pulse.districts[d.id]
          const { level, label } = pulseBand(score)
          const Icon = severityIcon[level]
          return (
            <li key={d.id}>
              <button type="button" aria-pressed={shown === d.id} onClick={() => setOpen(d.id)} className="group grid w-full grid-cols-[1.25rem_5.5rem_minmax(0,1fr)_2.25rem] items-center gap-3 rounded-md px-2.5 py-2 text-left transition-[background-color,scale] duration-150 hover:bg-hover active:scale-[0.99] aria-pressed:bg-sunken">
                <Icon size={17} strokeWidth={2.4} aria-label={label} className={tone[level]} />
                <span className="text-body font-semibold">{d.name}</span>
                <span aria-hidden className="h-2.5 overflow-hidden rounded-full bg-line/60"><motion.span className={cn('block h-full origin-left rounded-full', fill[level])} style={{ width: `${score}%` }} initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.8, ease: ease.out }} /></span>
                <span className="display-face tabular text-right text-[1.125rem]">{score}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="mt-auto pt-6" aria-live="polite">
        <p className="text-small font-semibold text-ink-2">How {districts.find((d) => d.id === shown)?.name} got its score</p>
        <ul className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-2 text-small">
          <li className="tabular rounded-sm bg-sunken px-2 py-1 font-semibold">100</li>
          {own.parts.filter((p) => p.count > 0).map((p) => <li key={p.id} className="rounded-sm bg-sunken px-2 py-1"><strong className="tabular font-semibold">{signed(p.points)}</strong> for {partText[p.id].label(p.count)}</li>)}
          <li className="tabular rounded-sm bg-primary px-2 py-1 font-semibold text-on-primary">= {own.score}</li>
        </ul>
      </div>
    </article>
  )
}

export function Showcases() {
  return (
    <Part label="Features" className="bg-sunken">
      <Column>
        <PartTitle title="Write it the way you would say it" from="right" className="lg:ml-auto">Type a problem, or pick an example. This is the same reader that checks real reports in the app, so you can see what it understands and what it does not.</PartTitle>
        <Reveal from="centre" className="mt-10"><TryTheAi /></Reveal>
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <Reveal from="left"><Together /></Reveal>
          <Reveal from="right"><Scores /></Reveal>
        </div>
      </Column>
    </Part>
  )
}
