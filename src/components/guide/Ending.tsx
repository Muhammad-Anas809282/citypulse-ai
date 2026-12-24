import { ArrowRight, Play } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { close, start } from '@/app/guide/player'
import type { StoryFigures, StoryMoment } from '@/domain/story'
import { cn } from '@/lib/cn'
import { useGuide } from '@/store/guide'
import { Button } from '../ui/Button'
import { DemoTag } from '../ui/Badge'

const moments: { id: StoryMoment; label: string }[] = [
  { id: 'before', label: 'Before' },
  { id: 'open', label: 'While it was open' },
  { id: 'after', label: 'After the repair' },
]
/** `better`: which way is good. */
const rows: { id: keyof StoryFigures; label: string; better: 1 | -1 }[] = [
  { id: 'score', label: 'City Pulse Score', better: 1 },
  { id: 'district', label: 'Score of District East', better: 1 },
  { id: 'open', label: 'Open reports', better: -1 },
  { id: 'agreed', label: 'Repairs agreed this week', better: 1 },
]

/** What one report changed, counted three times from the same data. */
export function Ending() {
  const figures = useGuide((s) => s.figures)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus({ preventScroll: true }), [])
  return (
    <section aria-label="The end of the demo" className="layer-dialog max-h-[calc(100dvh-var(--guide)-2rem)] overflow-y-auto rounded-xl border border-line bg-surface p-5 text-ink shadow-float sm:p-7" data-state="open">
      <div className="flex items-start justify-between gap-3"><h2 ref={title} tabIndex={-1} className="text-h1 outline-none max-sm:text-h2">One report changed this</h2><DemoTag /></div>
      <p className="mt-1.5 max-w-prose text-body text-ink-2">From an open manhole to a repair Ayesha agreed to. Every number is counted from the demo’s own data.</p>
      <table className="mt-5 w-full max-sm:mt-3 border-collapse text-left">
        <caption className="sr-only">The city before the report, while it was open, and after the repair</caption>
        <thead><tr className="border-b border-line text-small text-ink-3"><th scope="col" className="pb-2 font-semibold"><span className="sr-only">Figure</span></th>{moments.map((m) => <th key={m.id} scope="col" className="pb-2 pl-3 text-right align-bottom font-semibold">{m.label}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">
          {rows.map(({ id, label, better }) => {
            const [before, after] = [figures.before?.[id], figures.after?.[id]]
            const improved = before !== undefined && after !== undefined && (after - before) * better > 0
            return (
              <tr key={id}>
                <th scope="row" className="py-3 text-body leading-snug font-normal text-ink-2 max-sm:py-2">{label}</th>
                {moments.map((m) => <td key={m.id} className={cn('display-face tabular py-3 pl-3 text-right text-[1.5rem] leading-none sm:text-[1.75rem]', m.id !== 'after' ? 'text-ink-3' : improved ? 'text-success' : 'text-ink')}>{figures[m.id]?.[id] ?? '-'}</td>)}
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="mt-6 flex flex-wrap gap-2 max-sm:mt-4 max-sm:*:grow"><Button trailingIcon={ArrowRight} onClick={close}>Look around yourself</Button><Button variant="secondary" icon={Play} onClick={() => void start({ auto: true })}>Play it again</Button></div>
    </section>
  )
}
