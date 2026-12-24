import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { Reveal } from '../motion/Reveal'
import { Column, Part, PartTitle } from './parts'
import { Stage } from './Stage'

const steps = [
  { title: 'You show the problem', body: 'A photo, a place and one sentence. English, Urdu and Roman Urdu all work.' },
  { title: 'AI sorts it', body: 'It suggests what kind of problem this is, how serious it is and who looks after it. You can change any of it before you send.' },
  { title: 'A department takes it', body: 'The report joins a queue sorted by urgency. An officer is sent, and everyone can see how long it should take.' },
  { title: 'You have the last word', body: 'The crew sends a photo of the repair and asks whether it worked. If it did not, you send it back.' },
]

/** Pinned on a large screen, where scrolling walks one report from the street to the repair. */
function Walk() {
  const root = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLSpanElement>(null)
  const trigger = useRef<ScrollTrigger | null>(null)
  const [step, setStep] = useState(0)
  useGSAP(
    () => {
      trigger.current = ScrollTrigger.create({
        trigger: root.current,
        start: 'top top',
        end: () => `+=${window.innerHeight * 2.6}`,
        pin: true,
        anticipatePin: 1,
        onUpdate: ({ progress }) => {
          setStep(Math.min(steps.length - 1, Math.floor(progress * steps.length)))
          gsap.set(line.current, { scaleY: progress })
        },
      })
    },
    { scope: root },
  )
  /** Pressing a step scrolls to it, so the page and the picture never disagree. */
  const open = (i: number) => {
    const { start, end } = trigger.current!
    window.scrollTo({ top: start + ((end - start) * (i + 0.5)) / steps.length, behavior: 'smooth' })
  }
  return (
    <div ref={root} className="flex h-dvh min-h-[40rem] items-center pt-18">
      <Column className="grid items-center gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)]">
        <div>
          <h2 className="text-title">From your photo to a fixed street</h2>
          <ol className="relative mt-9 grid gap-1 pl-7">
            <li aria-hidden className="absolute inset-y-3 left-1 w-0.5 overflow-hidden rounded-full bg-line"><span ref={line} className="block size-full origin-top scale-y-0 bg-primary" /></li>
            {steps.map((s, i) => (
              <li key={s.title}>
                <button type="button" onClick={() => open(i)} aria-current={step === i ? 'step' : undefined} className="group block w-full rounded-md py-2.5 text-left">
                  <span className={cn('block text-h2 font-semibold transition-colors duration-200', step === i ? 'text-ink' : 'text-ink-3 group-hover:text-ink-2')}>{s.title}</span>
                  <span className={cn('grid transition-[grid-template-rows,opacity] duration-300 ease-out', step === i ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}><span className="overflow-hidden"><span className="block max-w-md pt-1.5 text-body text-ink-2">{s.body}</span></span></span>
                </button>
              </li>
            ))}
          </ol>
        </div>
        <Stage step={step} className="aspect-8/6 max-h-[70dvh] w-full" />
      </Column>
    </div>
  )
}

/** The same four steps one under the other, for phones and for anyone who asked for less motion. */
function Listed() {
  return (
    <Column className="py-20 sm:py-28">
      <PartTitle title="From your photo to a fixed street" />
      <ol className="mt-12 grid gap-16">
        {steps.map((s, i) => (
          <li key={s.title} className="grid grid-cols-1 items-center gap-6 md:grid-cols-2 md:gap-10">
            <Reveal from={i % 2 ? 'right' : 'left'}><h3 className="text-h1">{s.title}</h3><p className="mt-2.5 max-w-md text-lead text-ink-2">{s.body}</p></Reveal>
            <Reveal from={i % 2 ? 'left' : 'right'}><Stage step={i} className="aspect-4/5 w-full sm:aspect-8/6" /></Reveal>
          </li>
        ))}
      </ol>
    </Column>
  )
}

export function HowItWorks() {
  const [walk] = useState(() => window.matchMedia('(min-width: 64rem) and (min-height: 42rem) and (prefers-reduced-motion: no-preference)').matches)
  return <Part id="how" label="How it works" className="py-0 sm:py-0">{walk ? <Walk /> : <Listed />}</Part>
}
