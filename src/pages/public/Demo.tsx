import { Play, SkipForward } from 'lucide-react'
import { useEffect, useState } from 'react'
import { play, start } from '@/app/guide/player'
import { preload } from '@/app/screens'
import { Column } from '@/components/landing/parts'
import { ResetDemo } from '@/components/landing/ResetDemo'
import { SiteFooter } from '@/components/landing/SiteFooter'
import { SiteHeader } from '@/components/landing/SiteHeader'
import { SitePage } from '@/components/landing/SitePage'
import { MediaImage } from '@/components/media/MediaImage'
import { Reveal } from '@/components/motion/Reveal'
import { Avatar, Button, DemoTag } from '@/components/ui'
import { modKey } from '@/config/shortcuts'
import { demoSite, isLive } from '@/lib/mode'
import { story, storyParts } from '@/config/story'
import { storyReport } from '@/data/story'
import type { StoryStep } from '@/domain/story'
import { useRun } from '@/store/guide'

const chapters = story.reduce<{ part: StoryStep['part']; from: number; steps: StoryStep[] }[]>((list, step, index) => {
  const last = list.at(-1)
  if (last?.part === step.part) last.steps.push(step)
  else list.push({ part: step.part, from: index, steps: [step] })
  return list
}, [])

const tips: [string, string][] = [
  ['Page Down, or a presentation clicker', 'Finishes the step that is on, or starts the next one.'],
  [`${modKey} and full stop`, 'Pauses, and goes on.'],
  ['Press anything in the app', 'The guide stops by itself, so you can answer a question. Play goes on from there.'],
  ['The list of steps', 'Skips to a later step, and really does the ones between. A finished step can be shown again.'],
  ['Reset demo', 'Puts everything back for the next person. It takes about a second.'],
]

function Begin() {
  const { status, at } = useRun()
  const [busy, setBusy] = useState<'auto' | 'steps' | null>(null)
  const begin = (which: 'auto' | 'steps') => {
    setBusy(which)
    start({ auto: which === 'auto' }).catch(() => setBusy(null))
  }
  const stopped = status === 'held' || status === 'stuck'
  return (
    <div onPointerEnter={() => preload('/citizen/feed')} onFocus={() => preload('/citizen/feed')}>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button size="lg" icon={Play} loading={busy === 'auto'} disabled={busy !== null} onClick={() => begin('auto')}>Play it for me</Button>
        <Button size="lg" variant="secondary" icon={SkipForward} loading={busy === 'steps'} disabled={busy !== null} onClick={() => begin('steps')}>Step by step</Button>
      </div>
      <p className="mt-4 max-w-md text-small text-ink-3">Starting puts this browser back to the original demo data. Anything you added here is removed.</p>
      {stopped && !busy && (
        <div className="mt-6 flex max-w-md flex-wrap items-center justify-between gap-3 rounded-md bg-sunken p-3.5"><p className="text-body">You stopped at step {at + 1} of {story.length}.</p><Button variant="secondary" size="sm" onClick={play}>Carry on</Button></div>
      )}
    </div>
  )
}

/** A live build has real people in it, so the story plays on the demo site. */
function ToDemoSite() {
  useEffect(() => window.location.replace(demoSite), [])
  return <p className="p-8"><a href={demoSite}>Open the guided demo</a></p>
}

/** Where the guided demo starts, and what it will show. */
function Demo() {
  useEffect(() => {
    document.title = 'Guided demo · CityPulse AI'
  }, [])
  return (
    <SitePage header={<SiteHeader />}>
      <main id="main" tabIndex={-1} className="pt-18 outline-none">
        <Column className="py-14 sm:py-20">
          <div className="grid items-center gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <Reveal from="left">
              <h1 className="max-w-[13ch] text-title">One report, from the street to the repair</h1>
              <p className="mt-5 max-w-[34rem] text-lead text-ink-2">Fifteen steps on the real screens, through the eyes of three people. It takes three minutes, and you can stop at any point.</p>
              <Begin />
            </Reveal>
            <Reveal from="right">
              <figure>
                <div className="overflow-hidden rounded-xl aspect-8/5"><MediaImage media={{ ...storyReport.photo, id: 'story-cover' }} /></div>
                <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 text-small text-ink-3">What Ayesha sees on her way to work. Drawn for this demo.<DemoTag /></figcaption>
              </figure>
            </Reveal>
          </div>

          <section aria-labelledby="what-happens" className="mt-20 border-t border-line pt-12 sm:mt-24">
            <h2 id="what-happens" className="text-h1">What happens</h2>
            <div className="mt-8 grid gap-10">
              {chapters.map(({ part, from, steps }) => (
                <div key={from} className="grid gap-x-10 gap-y-4 md:grid-cols-[14rem_minmax(0,1fr)]">
                  <Reveal from="left"><h3 className="flex items-center gap-3 text-h3"><Avatar name={storyParts[part].name} /><span className="leading-tight">{storyParts[part].name}<span className="block font-sans text-small font-normal [font-stretch:100%] text-ink-3">{storyParts[part].who}</span></span></h3></Reveal>
                  <Reveal from="below">
                    <ol start={from + 1} className="border-t border-line">
                      {steps.map((s, i) => (
                        <li key={s.id} className="flex gap-4 border-b border-line py-3.5">
                          <span aria-hidden className="display-face tabular w-8 shrink-0 text-[1.375rem] leading-7 text-primary">{from + i + 1}</span>
                          <span><span className="block text-h3 leading-7 font-semibold">{s.title}</span><span className="mt-0.5 block max-w-prose text-body text-ink-2">{s.says}</span></span>
                        </li>
                      ))}
                    </ol>
                  </Reveal>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="presenting" className="mt-16 grid gap-x-10 gap-y-6 border-t border-line pt-12 md:grid-cols-[14rem_minmax(0,1fr)]">
            <Reveal from="left"><h2 id="presenting" className="text-h1">If you are presenting</h2></Reveal>
            <Reveal from="below">
              <dl className="divide-y divide-line border-y border-line">{tips.map(([what, does]) => <div key={what} className="py-3.5 sm:grid sm:grid-cols-[16rem_minmax(0,1fr)] sm:gap-6"><dt className="text-body font-semibold">{what}</dt><dd className="text-body text-ink-2 max-sm:mt-0.5">{does}</dd></div>)}</dl>
              <div className="mt-8"><ResetDemo /></div>
            </Reveal>
          </section>
        </Column>
      </main>
      <SiteFooter />
    </SitePage>
  )
}

// A live build sends visitors to the demo site instead.
export default isLive ? ToDemoSite : Demo
