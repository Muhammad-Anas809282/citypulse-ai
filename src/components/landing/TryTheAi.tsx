import { ArrowRight, Building2, Languages, PenLine, TriangleAlert, UserRoundSearch } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { askDraft } from '@/data/ai/readings/draft'
import { samples } from '@/data/samples'
import { BODY_MAX, BODY_MIN, type Triage } from '@/domain/reporting'
import { can } from '@/domain/access'
import { cn } from '@/lib/cn'
import { isLive } from '@/lib/mode'
import { ease } from '@/lib/motion'
import { useReading as useAnswer } from '@/lib/useReading'
import { useDirectory } from '@/store/directory'
import { draftStarted, useDraft } from '@/store/draft'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { isUrdu } from '../community/UserText'
import { wizardPath } from '../report/paths'
import { AiTag, Button, CategoryIcon, SeverityBadge, Skeleton, Textarea } from '../ui'

const said = (id: string) => samples.find((s) => s.id === id)!.body
/** One in each language people really write in. */
const examples = [{ label: 'English', body: said('manhole') }, { label: 'Roman Urdu', body: said('waste') }, { label: 'اردو', body: said('flood') }]
const PAUSE = 450

/** Reads as someone types, once they stop for a moment. */
function useReading(body: string) {
  const categories = useDirectory((s) => s.categories)
  const [asked, setAsked] = useState<string | null>(null)
  const short = body.trim().length < BODY_MIN
  useEffect(() => {
    if (short || !categories.length) return
    const timer = setTimeout(() => setAsked(body), PAUSE)
    return () => clearTimeout(timer)
  }, [body, short, categories])
  const answer = useAnswer(() => (asked === null ? null : askDraft({ media: [], body: asked, area: null, place: '', position: null }, categories)), [asked, categories])
  const failed = !short && asked === body && answer.status === 'error'
  return { triage: short || failed ? null : (answer.value ?? null), reading: !short && !failed && (asked !== body || answer.status === 'reading'), failed, retry: answer.retry }
}

function Verdict({ triage }: { triage: Triage }) {
  const { categories, departments } = useDirectory()
  const { category, severity, department, moderation, evidence, emergency, language } = triage
  const label = categories.find((c) => c.id === category?.value)?.label
  const owner = departments.find((d) => d.id === department.value)
  const blocked = moderation.checks.find((c) => !c.ok && c.id !== 'civic')
  if (blocked) {
    return <div className="grid gap-2"><TriangleAlert size={26} aria-hidden className="text-high" /><p className="text-h2 font-semibold">It would ask you to change this</p><p className="text-body text-ink-2">{blocked.text}. Reports are public, so this has to go before anyone else sees it.</p></div>
  }
  if (!category || moderation.verdict === 'review') {
    return <div className="grid gap-2"><UserRoundSearch size={26} aria-hidden className="text-primary" /><p className="text-h2 font-semibold">It would ask a person</p><p className="text-body text-ink-2">The AI is not sure this is a city problem. A moderator would read it first. It never throws a report away by itself.</p></div>
  }
  return (
    <div>
      <div className="flex items-center gap-4">
        <CategoryIcon id={category.value} />
        <div className="min-w-0 flex-1"><p className="text-h2 leading-tight font-semibold">{label}</p><p className="tabular text-small text-ink-2">{Math.round(category.confidence * 100)}% sure</p></div>
        <SeverityBadge level={severity.value} />
      </div>
      <dl className="mt-5 grid gap-3 border-t border-line pt-4 text-body">
        <div className="flex items-start gap-2.5"><Building2 size={18} aria-hidden className="mt-0.5 shrink-0 text-ink-3" /><dt className="sr-only">Department</dt><dd>Goes to <span className="font-semibold">{owner?.name}</span></dd></div>
        <div className="flex items-start gap-2.5"><Languages size={18} aria-hidden className="mt-0.5 shrink-0 text-ink-3" /><dt className="sr-only">Language</dt><dd>Written in {language}</dd></div>
        {evidence.length > 0 && <div className="flex items-start gap-2.5"><PenLine size={18} aria-hidden className="mt-0.5 shrink-0 text-ink-3" /><dt className="sr-only">Because of</dt><dd className="flex flex-wrap gap-1.5">{evidence.slice(0, 5).map((e) => <span key={e} dir="auto" className={cn('rounded-sm bg-ai-soft px-1.5 font-semibold text-ai-ink', isUrdu(e) && 'font-urdu leading-[2.1]')}>{e}</span>)}</dd></div>}
      </dl>
      {emergency && <p className="mt-4 rounded-md bg-critical-soft px-3 py-2.5 text-small font-semibold text-critical-ink">Someone may be in danger. The app would show the Rescue 1122 number first.</p>}
    </div>
  )
}

/** The simulated AI of the reporting wizard, on its own. Nothing typed here is sent or kept. */
export function TryTheAi() {
  const [body, setBody] = useState(examples[0]!.body)
  const { triage, reading, failed, retry } = useReading(body)
  const navigate = useNavigate()
  const box = useRef<HTMLTextAreaElement>(null)
  const { role, setRole } = useSession()
  const chosen = useMemo(() => examples.find((e) => e.body === body)?.label, [body])
  const carryOn = () => {
    const draft = useDraft.getState()
    if (draftStarted(draft)) toast.info('You already have a report in progress', 'We opened that one and left it as it was.')
    else draft.update({ body })
    if (!can(role, 'report.create')) setRole('citizen')
    void navigate(wizardPath())
  }
  return (
    <div className="grid overflow-hidden rounded-xl border border-line bg-surface lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="flex flex-col p-5 sm:p-8">
        <label htmlFor="try-ai" className="text-h3 font-semibold">What is wrong?</label>
        <Textarea
          id="try-ai" ref={box} dir="auto" lang={isUrdu(body) ? 'ur' : undefined} maxLength={BODY_MAX} value={body} onChange={(e) => setBody(e.target.value)}
          className={cn('mt-3 min-h-44 flex-1 text-[1.125rem]', isUrdu(body) ? 'font-urdu leading-[2.4]' : 'leading-relaxed')}
        />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-small text-ink-3">Or try one in</span>
          {examples.map((e) => (
            <button key={e.label} type="button" aria-pressed={chosen === e.label} onClick={() => setBody(e.body)} className={cn('min-h-9 rounded-md pointer-coarse:min-h-11 border border-line-strong px-3 text-small font-semibold text-ink-2 transition-[border-color,background-color,color,scale] duration-150 hover:border-primary hover:text-ink active:scale-[0.97] aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary-ink', isUrdu(e.label) && 'px-4 font-urdu-name text-[0.9375rem] leading-[2.2]')}>{e.label}</button>
          ))}
        </div>
      </div>
      <div className="flex flex-col border-line bg-ai-soft/45 p-5 max-lg:border-t sm:p-8 lg:border-l" aria-live="polite" aria-busy={reading}>
        <span className="self-start"><AiTag>{isLive ? 'AI' : 'Simulated AI, in this browser'}</AiTag></span>
        <div className="relative mt-5 min-h-56 flex-1">
          <AnimatePresence mode="wait" initial={false}>
            {triage && !reading ? (
              <motion.div key={body} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ duration: 0.35, ease: ease.out }}><Verdict triage={triage} /></motion.div>
            ) : reading ? (
              <motion.div key="reading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} className="grid gap-3"><span className="sr-only">Reading</span><Skeleton className="h-12" /><Skeleton className="mt-3 h-5 w-3/4" /><Skeleton className="h-5 w-1/2" /><Skeleton className="h-5 w-2/3" /></motion.div>
            ) : failed ? (
              <div key="failed"><p className="text-body text-ink-2">The AI did not answer.</p><Button size="sm" variant="secondary" className="mt-2" onClick={retry}>Try again</Button></div>
            ) : (
              <p key="short" className="text-body text-ink-2">Write a little more, and it will say what it understood.</p>
            )}
          </AnimatePresence>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2"><Button trailingIcon={ArrowRight} disabled={!triage || triage.moderation.verdict === 'blocked'} onClick={carryOn}>Turn this into a report</Button><p className="text-small text-ink-3">Nothing is sent until you say so.</p></div>
      </div>
    </div>
  )
}
