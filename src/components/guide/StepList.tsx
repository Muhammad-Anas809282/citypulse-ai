import { Check, RotateCcw } from 'lucide-react'
import { choose, reset, setAuto } from '@/app/guide/player'
import { story, storyParts } from '@/config/story'
import type { StoryStep } from '@/domain/story'
import { cn } from '@/lib/cn'
import { useRun } from '@/store/guide'
import { Avatar } from '../ui/Avatar'
import { Button } from '../ui/Button'
import { Switch } from '../ui/Choice'

/** Neighbouring steps of the same person belong together. */
const chapters = story.reduce<{ part: StoryStep['part']; steps: { step: StoryStep; index: number }[] }[]>((list, step, index) => {
  const last = list.at(-1)
  if (last?.part === step.part) last.steps.push({ step, index })
  else list.push({ part: step.part, steps: [{ step, index }] })
  return list
}, [])

/** All fifteen steps. Finished ones can be seen again. Later ones are carried out on the way. */
export function StepList({ onChosen }: { onChosen: () => void }) {
  const { at, done, shown, auto } = useRun()
  return (
    <section aria-label="All steps" className="layer-pop flex max-h-[min(34rem,calc(100dvh-var(--guide)-6rem))] flex-col rounded-lg border border-line bg-surface text-ink shadow-float" data-state="open">
      <div className="overflow-y-auto overscroll-contain p-2">
        {chapters.map(({ part, steps }) => (
          <div key={steps[0]!.index} className="mb-1.5">
            <h2 className="flex items-center gap-2 px-2 pt-2 pb-1 font-sans text-small font-normal [font-stretch:100%] text-ink-3"><Avatar name={storyParts[part].name} size="sm" />{storyParts[part].name}, {storyParts[part].who.toLowerCase().replace('kmc', 'KMC')}</h2>
            <ol start={steps[0]!.index + 1}>
              {steps.map(({ step, index }) => {
                const here = index === (shown ?? at)
                const finished = index < done
                return (
                  <li key={step.id}>
                    <button
                      type="button"
                      aria-current={here ? 'step' : undefined}
                      onClick={() => { void choose(index); onChosen() }}
                      className={cn('flex min-h-10 w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-body transition-colors duration-150 hover:bg-hover pointer-coarse:min-h-11', here && 'bg-primary-soft font-semibold text-primary-ink')}
                    >
                      <span className={cn('tabular grid size-6 shrink-0 place-items-center rounded-full text-caption font-bold', finished ? 'bg-primary text-on-primary' : here ? 'bg-surface text-primary-ink' : 'bg-sunken text-ink-2')}>{finished ? <Check size={14} strokeWidth={3} aria-hidden /> : index + 1}</span>
                      <span className="min-w-0 flex-1 leading-snug"><span className="sr-only">{finished ? `Step ${index + 1}, finished. See it again: ` : index === at ? `Step ${index + 1}: ` : `Go on to step ${index + 1}: `}</span>{step.title}</span>
                    </button>
                  </li>
                )
              })}
            </ol>
          </div>
        ))}
      </div>
      <div className="border-t border-line px-4 py-1.5"><Switch label="Play on by itself" detail="Switch off to press Next after each step" checked={auto} onCheckedChange={setAuto} /><Button variant="ghost" size="sm" icon={RotateCcw} className="mb-1.5 -ml-3" onClick={() => { void reset(); onChosen() }}>Reset demo</Button></div>
    </section>
  )
}
