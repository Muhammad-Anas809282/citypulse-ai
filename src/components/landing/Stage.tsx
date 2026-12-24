import { Camera, Check, Clock4, HardHat, RotateCcw, Undo2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState, type ReactNode } from 'react'
import { askDraft } from '@/data/ai/readings/draft'
import { askRisks } from '@/data/ai/readings/risks'
import { samples } from '@/data/samples'
import { noReading, priorityOf } from '@/domain/priority'
import { targetText } from '@/domain/report'
import { composeReport, startChoices, type Choices, type ReportDraft } from '@/domain/reporting'
import type { DrawnMedia } from '@/domain/types'
import { cn } from '@/lib/cn'
import { ease } from '@/lib/motion'
import { useReading } from '@/lib/useReading'
import { useCategory, useDepartment, useDirectory } from '@/store/directory'
import { useOperations } from '@/store/operations'
import { PriorityMark } from '../department/parts'
import { Scene } from '../media/Scene'
import { AiTag, Button, CategoryIcon, SeverityBadge } from '../ui'

const sample = samples[0]!
const photo: DrawnMedia = { ...sample.media, id: 'stage' }
const draft: ReportDraft = { media: [photo], body: sample.body, area: sample.area, place: sample.place, position: sample.position }

/** What the platform really says about this report: the same reader and the same rules the app uses. Null until it has been read. */
function useVerdict() {
  const categories = useDirectory((s) => s.categories)
  const officers = useOperations((s) => s.officers)
  const { value: triage } = useReading(() => (categories.length ? askDraft(draft, categories) : null), [categories])
  const report = useMemo(() => (triage ? { ...composeReport(draft, startChoices(triage, categories) as Choices, triage, categories, 'stage', Date.now()), id: 'stage' } : null), [triage, categories])
  const { value: risks } = useReading(() => (report ? askRisks([report], []) : null), [report])
  return useMemo(() => {
    if (!triage || !report) return null
    const { score } = priorityOf(report, risks?.get(report.id) ?? noReading, Date.now())
    return { triage, report, score, officer: officers.find((o) => o.departmentId === report.departmentId && o.onShift) }
  }, [triage, report, risks, officers])
}

const Panel = ({ className, children }: { className?: string; children: ReactNode }) => (
  <motion.div
    initial={{ opacity: 0, x: 28 }}
    animate={{ opacity: 1, x: 0 }}
    exit={{ opacity: 0, x: 14, transition: { duration: 0.14 } }}
    transition={{ duration: 0.45, delay: 0.12, ease: ease.out }}
    className={cn('absolute rounded-lg bg-surface p-4 text-ink shadow-float sm:p-5', className)}
  >
    {children}
  </motion.div>
)
const corner = 'absolute size-8 border-white sm:size-9'
/** The whole drawing, wider than its frame, so what is marked on it stays in place whatever the frame crops. */
const street = 'absolute inset-y-0 left-1/2 aspect-8/5 h-full -translate-x-[58%]'

/** Is it fixed? The question every repair ends with. Answering here changes nothing. */
function Question() {
  const [answer, setAnswer] = useState<'yes' | 'no' | null>(null)
  if (answer) {
    return (
      <div role="status">
        <p className="flex items-center gap-2 text-h3 font-semibold">{answer === 'yes' ? <Check size={20} aria-hidden className="text-success" /> : <Undo2 size={20} aria-hidden className="text-primary" />}{answer === 'yes' ? 'The report is closed' : 'It goes back to the crew'}</p>
        <p className="mt-1.5 text-small text-ink-2">{answer === 'yes' ? 'Everyone who confirmed it is told, and the district’s score goes up.' : 'With your reason and a new photo. The clock never stopped.'}</p>
        <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => setAnswer(null)} className="mt-2 -ml-3">Ask me again</Button>
      </div>
    )
  }
  return (
    <>
      <p className="text-h3 font-semibold">Is it fixed?</p>
      <p className="mt-1 text-small text-ink-2">The crew has sent this photo. Try answering.</p>
      <div className="mt-3.5 flex gap-2"><Button size="sm" icon={Check} onClick={() => setAnswer('yes')}>Yes, it is</Button><Button size="sm" variant="secondary" icon={Undo2} onClick={() => setAnswer('no')}>Not yet</Button></div>
    </>
  )
}

/** One report at one of its four steps, on the street it is about. */
export function Stage({ step, className }: { step: number; className?: string }) {
  const verdict = useVerdict()
  const category = useCategory(verdict?.report.category ?? 'road')
  const department = useDepartment(verdict?.report.departmentId ?? 'kmc')
  const boxes = verdict?.triage.detections.stage ?? []
  return (
    <div className={cn('relative isolate overflow-hidden rounded-xl bg-side', className)}>
      <div className={street}><Scene media={photo} /></div>
      <motion.div className="absolute inset-0" initial={false} animate={{ opacity: step === 3 ? 1 : 0 }} transition={{ duration: 0.6, ease: ease.out }}><div className={street}><Scene media={{ ...photo, fixed: true, alt: '' }} /></div></motion.div>
      <motion.div aria-hidden className="absolute inset-0 bg-side" initial={false} animate={{ opacity: step === 2 ? 0.5 : 0 }} transition={{ duration: 0.4 }} />
      <AnimatePresence>
        {step === 0 && (
          <motion.div key="camera" exit={{ opacity: 0, scale: 1.04, transition: { duration: 0.18 } }} initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, ease: ease.out }} className="absolute inset-0">
            <span aria-hidden className="absolute top-[46%] right-[8%] bottom-[7%] left-[20%] max-sm:left-[8%]">
              <span className={cn(corner, 'top-0 left-0 border-t-3 border-l-3')} /><span className={cn(corner, 'top-0 right-0 border-t-3 border-r-3')} /><span className={cn(corner, 'bottom-0 left-0 border-b-3 border-l-3')} /><span className={cn(corner, 'right-0 bottom-0 border-r-3 border-b-3')} />
            </span>
            <span className="absolute inset-x-4 top-4 flex items-start gap-3 sm:inset-x-6 sm:top-6">
              <span className="max-w-md rounded-lg bg-surface p-4 text-body leading-snug text-ink shadow-float">{sample.body}</span>
              <span aria-hidden className="ml-auto grid size-14 shrink-0 place-items-center rounded-full bg-white text-[#0c2227] ring-4 ring-white/35 max-sm:hidden"><Camera size={24} /></span>
            </span>
          </motion.div>
        )}
        {step === 1 && (
          <motion.div key="reading" exit={{ opacity: 0, transition: { duration: 0.14 } }} className="absolute inset-0">
            <span aria-hidden className="absolute inset-0 overflow-hidden"><span className="absolute inset-0 animate-[scan_1.7s_var(--ease-in-out)_2_alternate_both] border-b-2 border-ai bg-linear-to-t from-ai/45 to-transparent to-45% motion-reduce:hidden" /></span>
            <div className={street}>{boxes.map((d, i) => (
              <motion.span key={d.label} aria-hidden initial={{ opacity: 0, scale: 1.15 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.5 + i * 0.18, duration: 0.35, ease: ease.out }} className="absolute rounded-sm border-2 border-white" style={{ left: `${d.box.x}%`, top: `${d.box.y}%`, width: `${d.box.width}%`, height: `${d.box.height}%` }}>
                <span className="absolute -top-px left-0 -translate-y-full rounded-t-sm bg-ai px-1.5 py-0.5 text-caption font-semibold whitespace-nowrap text-on-ai">{d.label}</span>
              </motion.span>
            ))}</div>
          </motion.div>
        )}
        {step === 1 && verdict?.triage.category && (
          <Panel key="verdict" className="top-4 right-4 left-4 sm:top-6 sm:right-6 sm:left-auto sm:w-80">
            <AiTag>Simulated AI suggests</AiTag>
            <div className="mt-3 flex items-center gap-3"><CategoryIcon id={verdict.report.category} /><span className="min-w-0 flex-1"><span className="block text-h3 font-semibold">{category?.label}</span><span className="tabular text-small text-ink-2">{Math.round(verdict.triage.category.confidence * 100)}% sure</span></span><SeverityBadge level={verdict.report.severity} /></div>
            <p className="mt-3 border-t border-line pt-3 text-small text-ink-2">Goes to <span className="font-semibold text-ink">{department?.name}</span></p>
          </Panel>
        )}
        {step === 2 && verdict && (
          <Panel key="desk" className="inset-x-4 top-1/2 mx-auto max-w-md -translate-y-1/2 sm:inset-x-10">
            <div className="flex items-start gap-4">
              <PriorityMark score={verdict.score} size="lg" />
              <div className="min-w-0"><p className="text-h3 leading-snug font-semibold">{verdict.report.title}</p><p className="mt-1 text-small text-ink-2">{sample.area}, with {department?.shortName}</p><p className="mt-1 text-small text-ink-2">Urgency {verdict.score} of 100. It rises as neighbours confirm it.</p></div>
            </div>
            <dl className="mt-4 grid gap-2.5 border-t border-line pt-4 text-body">
              <div className="flex items-center gap-2.5"><Clock4 size={18} aria-hidden className="text-ink-3" /><dt className="text-ink-2">To be fixed within</dt><dd className="ml-auto font-semibold">{targetText(verdict.report.severity)}</dd></div>
              {verdict.officer && <div className="flex items-center gap-2.5"><HardHat size={18} aria-hidden className="text-ink-3" /><dt className="text-ink-2">On the way</dt><dd className="ml-auto font-semibold">{verdict.officer.name}</dd></div>}
            </dl>
          </Panel>
        )}
        {step === 3 && <Panel key="answer" className="right-4 bottom-4 left-4 sm:right-auto sm:bottom-6 sm:left-6 sm:w-80"><Question /></Panel>}
      </AnimatePresence>
    </div>
  )
}
