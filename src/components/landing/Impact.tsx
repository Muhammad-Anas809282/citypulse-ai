import { ArrowRight } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo } from 'react'
import { shareText } from '@/domain/performance'
import { changeOver } from '@/domain/showcase'
import { useNow } from '@/lib/time'
import { useOperations } from '@/store/operations'
import { Reveal } from '../motion/Reveal'
import { DemoTag, Skeleton } from '../ui'
import { Column, Part, PartTitle, WhenNear } from './parts'

const ShareChart = lazy(() => import('./ShareChart'))
const waiting = <Skeleton className="h-80" />

/** Always hours, so the two figures compare at a glance. */
const hours = (n: number | null) => (n === null ? 'None yet' : `${Math.round(n)} hours`)

/** Twelve weeks of the demo's own repairs. The point is the measuring, so it says plainly that the figures are made up. */
export function Impact() {
  const now = useNow()
  const { history, loadHistory } = useOperations()
  useEffect(() => {
    void loadHistory()
  }, [loadHistory])
  const change = useMemo(() => (history.length ? changeOver(history, now) : null), [history, now])
  const rows = change && [
    { label: 'Finished inside the target', from: shareText(change.first.onTarget), to: shareText(change.last.onTarget) },
    { label: 'A typical repair takes', from: hours(change.first.fixHours), to: hours(change.last.fixHours) },
    { label: 'Citizens who agree it worked', from: shareText(change.first.agreed), to: shareText(change.last.agreed) },
  ]
  return (
    <Part label="Impact" className="border-t border-line bg-surface">
      <Column>
        <PartTitle title="What gets counted gets fixed" from="right">When every report has a clock and every repair is checked by the person who asked, a city can see whether it is getting better.</PartTitle>
        <div className="mt-12 grid grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Reveal from="left">
            <h3 className="text-h3">Repairs finished inside their target, each week</h3>
            <WhenNear className="mt-4 min-h-80" waiting={waiting}><Suspense fallback={waiting}>{change ? <ShareChart weeks={change.weeks} /> : waiting}</Suspense></WhenNear>
          </Reveal>
          <Reveal stagger from="right" className="grid content-start">
            <p className="flex items-center justify-between gap-3 border-b border-line pb-3 text-small text-ink-3">First four weeks, then the last four<DemoTag /></p>
            {rows?.map((r) => (
              <div key={r.label} className="border-b border-line py-5">
                <p className="text-body text-ink-2">{r.label}</p>
                <p className="tabular mt-1.5 flex flex-wrap items-center gap-x-3 text-h1"><span className="display-face text-ink-3">{r.from}</span><ArrowRight size={22} aria-label="then" className="text-ink-3" /><span className="display-face text-primary">{r.to}</span></p>
              </div>
            ))}
            <p className="pt-4 text-small text-ink-3">These are twelve weeks of invented jobs, counted the way real ones would be. They say nothing about any real department.</p>
          </Reveal>
        </div>
      </Column>
    </Part>
  )
}
