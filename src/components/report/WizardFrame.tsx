import { ArrowRight, Check, ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { wizardSteps, type WizardStep } from '@/domain/reporting'
import { cn } from '@/lib/cn'
import { Button } from '../ui'

const names: Record<WizardStep, string> = { evidence: 'What', location: 'Where', check: 'Check', preview: 'Send' }

/** Finished steps are links back. Later steps open in order. */
export function WizardProgress({ step, onOpen }: { step: WizardStep; onOpen: (step: WizardStep) => void }) {
  const at = wizardSteps.indexOf(step)
  return (
    <nav aria-label={`Step ${at + 1} of ${wizardSteps.length}`} className="mb-7">
      <ol className="flex gap-1.5 sm:gap-2">
        {wizardSteps.map((s, i) => {
          const done = i < at
          const body = (
            <>
              <span className="block h-1.5 overflow-hidden rounded-full bg-line"><span className="block size-full origin-left rounded-full bg-primary transition-transform duration-300 ease-out" style={{ transform: `scaleX(${i <= at ? 1 : 0})` }} /></span>
              <span className={cn('mt-2 flex items-center gap-1.5 text-small', i === at ? 'font-semibold text-ink' : 'text-ink-3')}>{done && <Check size={14} strokeWidth={3} aria-hidden className="text-primary" />}{names[s]}</span>
            </>
          )
          return (
            <li key={s} className="flex-1" aria-current={i === at ? 'step' : undefined}>
              {done ? <button type="button" onClick={() => onOpen(s)} aria-label={`Back to ${names[s].toLowerCase()}`} className="block min-h-11 w-full rounded-sm pt-2 text-left transition-colors hover:[&_span]:text-ink">{body}</button> : <div className="min-h-11 pt-2">{body}</div>}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

interface WizardBodyProps {
  children: ReactNode
  aside?: ReactNode
  onBack?: () => void
  /** Replaces the usual Continue button. */
  action?: ReactNode
  onNext?: () => void
  nextLabel?: string
}

/** Main column, supporting column, and one row of buttons that stays within reach on a phone. */
export function WizardBody({ children, aside, onBack, action, onNext, nextLabel = 'Continue' }: WizardBodyProps) {
  return (
    <div className={cn('grid grid-cols-1 items-start gap-6 xl:gap-8', aside && 'xl:grid-cols-[minmax(0,1fr)_20rem]')}>
      <div className="min-w-0">
        {children}
        <div className="sticky bottom-(--bar) z-10 -mx-4 mt-6 flex items-center justify-between gap-3 max-[359px]:gap-0 max-[359px]:[&_button]:px-3.5 border-t border-line bg-canvas px-4 py-3 sm:-mx-6 sm:px-6 xl:static xl:mx-0 xl:border-0 xl:bg-transparent xl:px-0">
          {onBack ? <Button variant="ghost" icon={ChevronLeft} onClick={onBack}>Back</Button> : <span />}
          {action ?? (onNext && <Button size="lg" trailingIcon={ArrowRight} onClick={onNext}>{nextLabel}</Button>)}
        </div>
      </div>
      {aside && <aside className="grid items-start gap-5 md:max-xl:grid-cols-2 xl:sticky xl:top-22">{aside}</aside>}
    </div>
  )
}
