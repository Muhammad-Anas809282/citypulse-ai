import { ListOrdered, Pause, Play, RotateCcw, SkipForward, X, type LucideIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from 'react'
import { back, close, hold, next, play, reset } from '@/app/guide/player'
import { story, storyParts } from '@/config/story'
import { modKey } from '@/config/shortcuts'
import { clockText, secondsLeft } from '@/domain/story'
import { cn } from '@/lib/cn'
import { onClock, useRun, type HoldReason } from '@/store/guide'
import { Avatar } from '../ui/Avatar'
import { StepList } from './StepList'

/** Said in place of the story while it is held. Pausing on purpose, and waiting for Next, need no explanation. */
const reasons: Partial<Record<HoldReason, string>> = {
  yours: 'Paused, because you used the app. Look around, then press Play to go on.',
  hidden: 'Paused while this tab was out of sight. Press Play to go on.',
  reloaded: 'The page was loaded again. Press Play to go on from this step.',
  ready: 'Everything is back at the start. Press Play when you are ready.',
}

const control = 'inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-md text-body font-semibold transition-[background-color,color,scale] duration-150 ease-out focus-visible:outline-side-accent active:scale-[0.97]'
const Quiet = ({ icon: Icon, label, className, ...props }: { icon: LucideIcon; label: string } & ComponentProps<'button'>) => (
  <button type="button" aria-label={label} title={label} className={cn(control, 'w-11 text-side-ink-2 hover:bg-side-raised hover:text-side-ink', className)} {...props}><Icon size={19} aria-hidden /></button>
)

/** One line for the whole story. Each step is as long as it lasts, with a gap where we become somebody else. */
function Line() {
  const line = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => onClock(({ at, done, spent, status }) => {
    line.current?.querySelectorAll<HTMLElement>('[data-fill]').forEach((el, i) => {
      const filled = i < done || status === 'finished' ? 1 : i === at ? Math.min(1, spent / story[i]!.seconds) : 0
      el.style.transform = `scaleX(${filled})`
    })
  }), [])
  return (
    <div ref={line} aria-hidden className="flex h-1 gap-0.5">
      {story.map((s, i) => <span key={s.id} style={{ flexGrow: s.seconds }} className={cn('basis-0 overflow-hidden bg-side-line', i > 0 && story[i - 1]!.part !== s.part && 'ml-1.5')}><span data-fill className="block h-full origin-left scale-x-0 bg-side-accent transition-transform duration-200 ease-linear" /></span>)}
    </div>
  )
}

function TimeLeft({ className }: { className?: string }) {
  const text = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => onClock(({ at, done, spent, status }) => {
    if (text.current) text.current.textContent = clockText(status === 'finished' ? 0 : done > at ? secondsLeft(story, done) : secondsLeft(story, at, spent))
  }), [])
  return <span className={cn('shrink-0 text-small text-side-ink-2', className)} title="Time left when it plays by itself"><span className="sr-only">Time left: </span><span ref={text} className="tabular" /></span>
}

/** The guide's own strip. It takes its room from the page, so it never lies over the thing it talks about. */
export function Dock({ className }: { className?: string }) {
  const { status, why, at, done, shown, missing, auto } = useRun()
  const [listed, setListed] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const step = story[shown ?? at]!
  const who = storyParts[step.part]
  const finished = status === 'finished'
  const playing = status === 'playing'
  const looking = shown !== null

  useEffect(() => {
    if (!listed) return
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setListed(false) }
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setListed(false); root.current?.querySelector<HTMLElement>('[data-steps]')?.focus() } }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', escape, true)
    }
  }, [listed])

  const title = finished && !looking ? 'That was one report, from the street to the repair' : step.title
  const says = status === 'stuck' ? `The guide could not find ${missing}. Do it yourself, or let the guide try this step again.`
    : looking ? 'You are looking at this step again, as things are now. Nothing was undone.'
    : finished ? 'Reset the demo for the next person, or look around. Everything it did is still here.'
    : (status === 'held' && why && reasons[why]) || step.says
  const waits = status === 'held' && why === 'step'

  return (
    <div ref={root} className={cn('relative', className)}>
      {listed && <div className="absolute right-3 bottom-full mb-3 w-[min(26rem,calc(100vw-1.5rem))]"><StepList onChosen={() => setListed(false)} /></div>}
      <Line />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:px-5">
        <div className="flex w-40 shrink-0 items-center gap-2.5 max-xl:hidden"><Avatar name={who.name} className="bg-side-accent text-side" /><span className="min-w-0 leading-tight"><span className="block truncate text-body font-semibold">{who.name}</span><span className="block truncate text-small text-side-ink-2">{who.who}</span></span></div>
        <p className="flex w-full items-center justify-between gap-3 text-small leading-none text-side-ink-2 xl:hidden"><span className="truncate">{who.name}, {who.who.replace(/^[A-Z]/, (c) => c.toLowerCase())}</span><TimeLeft className="sm:hidden" /></p>
        <div className="flex min-w-0 flex-1 basis-72 items-start gap-3.5 max-sm:basis-full">
          <span aria-hidden className="display-face tabular min-w-8 text-right text-[2rem] leading-none text-side-accent max-sm:text-[1.625rem]">{story.indexOf(step) + 1}</span>
          <div className="min-w-0">
            <p className="text-h3 leading-snug font-semibold">{title}</p>
            <p className="mt-0.5 max-w-[62ch] text-body leading-snug text-side-ink-2 max-sm:text-small">{says}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1 max-sm:w-full">
          <TimeLeft className="mr-1.5 max-sm:hidden" />
          {status === 'stuck' ? <button type="button" onClick={play} className={cn(control, 'bg-side-accent px-4 text-side hover:bg-pulse')}><RotateCcw size={18} aria-hidden />Try again</button>
            : looking ? <button type="button" onClick={back} className={cn(control, 'bg-side-accent px-4 text-side hover:bg-pulse')}><Play size={18} fill="currentColor" aria-hidden />{finished ? 'Back to the end' : `Back to step ${Math.min(done, story.length - 1) + 1}`}</button>
            : finished ? <button type="button" onClick={() => void reset()} className={cn(control, 'bg-side-accent px-4 text-side hover:bg-pulse')}><RotateCcw size={18} aria-hidden />Reset demo</button>
            : (
              <>
                {!waits && <button type="button" onClick={playing ? () => hold('asked') : play} title={`${playing ? 'Pause' : 'Play'} (${modKey} .)`} className={cn(control, 'px-4 max-sm:px-3 sm:min-w-26', auto || !playing ? 'bg-side-accent text-side hover:bg-pulse' : 'border border-side-line text-side-ink hover:bg-side-raised')}>{playing ? <Pause size={18} fill="currentColor" aria-hidden /> : <Play size={18} fill="currentColor" aria-hidden />}{playing ? 'Pause' : 'Play'}</button>}
                <button type="button" onClick={next} title="Next step (Page Down)" className={cn(control, 'px-3.5 max-sm:px-3', waits ? 'min-w-26 bg-side-accent text-side hover:bg-pulse' : 'border border-side-line text-side-ink hover:bg-side-raised')}>Next<SkipForward size={17} fill="currentColor" aria-hidden /></button>
              </>
            )}
          <Quiet data-steps icon={ListOrdered} label="All steps" aria-expanded={listed} onClick={() => setListed((on) => !on)} className="max-sm:ml-auto" />
          {!finished && <Quiet icon={RotateCcw} label="Reset demo" onClick={() => void reset()} className="max-[359px]:hidden" />}
          <Quiet icon={X} label="Close the guide" onClick={close} />
        </div>
      </div>
    </div>
  )
}
