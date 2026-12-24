import { Check, LoaderCircle } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { triageStages, type TriageStage } from '@/data/ai/triage'
import { SURE, type Triage } from '@/domain/reporting'
import { severityMeta } from '@/domain/report'
import { cn } from '@/lib/cn'
import { ease } from '@/lib/motion'
import { useDirectory } from '@/store/directory'

const tasks: Record<TriageStage, string> = {
  read: 'Reading your words',
  moderate: 'Checking it can be public',
  classify: 'Finding the problem',
  severity: 'Judging how serious it is',
  duplicates: 'Looking for the same report nearby',
  department: 'Choosing who should fix it',
}

function useFindings(triage: Triage | null): Record<TriageStage, string> | null {
  const { categories, departments } = useDirectory()
  if (!triage) return null
  const { category, duplicates, moderation } = triage
  const likely = duplicates.filter((d) => d.likely).length
  return {
    read: `Written in ${triage.language}`,
    moderate: { clear: 'Fine to publish', review: 'A person will look too', blocked: 'Needs a change first' }[moderation.verdict],
    classify: category ? `${categories.find((c) => c.id === category.value)?.label}${category.confidence < SURE ? ', not sure' : ''}` : 'Could not tell',
    severity: severityMeta[triage.severity.value].label,
    duplicates: likely ? `${likely} likely ${likely === 1 ? 'match' : 'matches'}` : duplicates.length ? 'Nothing that matches' : 'None nearby',
    department: departments.find((d) => d.id === triage.department.value)?.shortName ?? '',
  }
}

/** The current stage in one line, for phones, where the full list sits below the photo. */
export function ScanNow({ done }: { done: TriageStage[] }) {
  const stage = triageStages[Math.min(done.length, triageStages.length - 1)]!
  return (
    <div aria-hidden className="mb-4 md:hidden">
      <div className="mb-2 flex gap-1">{triageStages.map((s, i) => <span key={s} className={cn('h-1 flex-1 rounded-full transition-colors duration-200', i < done.length ? 'bg-ai' : 'bg-ai-soft')} />)}</div>
      <p className="flex items-center gap-2 text-small font-semibold text-ai-ink"><LoaderCircle size={14} className="animate-spin [animation-duration:600ms]" />{tasks[stage]}</p>
    </div>
  )
}

/** The check, one line at a time. Each line swaps its task for what was found. */
export function ScanStages({ done, triage }: { done: TriageStage[]; triage: Triage | null }) {
  const findings = useFindings(triage)
  return (
    <ol aria-live="polite" className="grid gap-1">
      {triageStages.map((stage, i) => {
        const finished = done.includes(stage)
        const active = i === done.length
        return (
          <li key={stage} className={cn('flex min-h-13 items-center gap-3 transition-opacity duration-200', !finished && !active && 'opacity-45')}>
            <span className={cn('grid size-7 shrink-0 place-items-center rounded-full transition-colors duration-200', finished ? 'bg-ai text-on-ai' : 'bg-ai-soft text-ai-ink')}>
              {finished ? <Check size={16} strokeWidth={3} aria-hidden /> : active ? <LoaderCircle size={16} aria-hidden className="animate-spin [animation-duration:600ms]" /> : <span className="size-1.5 rounded-full bg-current" />}
            </span>
            <span className="min-w-0 leading-5">
              <span className={cn('block', finished ? 'text-small text-ink-3' : 'text-body')}>{tasks[stage]}</span>
              <AnimatePresence>
                {finished && findings && <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: ease.out }} className="block font-semibold">{findings[stage]}</motion.span>}
              </AnimatePresence>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
