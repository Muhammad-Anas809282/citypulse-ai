import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { ArrowRight, Check, Download, RotateCcw, X } from 'lucide-react'
import { useRef } from 'react'
import { Link } from 'react-router'
import { CoastLines } from '@/components/brand/CoastLines'
import { HeartbeatSwitch } from '@/components/brand/HeartbeatSwitch'
import { LivingMark, Logo, LogoMark, markSvg } from '@/components/brand/Logo'
import { Reveal } from '@/components/motion/Reveal'
import { Section } from '@/components/PageHeader'
import { Button, Card, CardHeader } from '@/components/ui'
import { cn } from '@/lib/cn'
import { toast } from '@/store/toast'

function Hero() {
  const ref = useRef<HTMLDivElement>(null)
  const timeline = useRef<gsap.core.Timeline>(null)

  useGSAP(
    () => {
      gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
        const mark = (part: string) => `[data-hero-mark] [data-part="${part}"]`
        const lengthOf = (_: number, el: SVGPathElement) => el.getTotalLength()
        timeline.current = gsap
          .timeline({ defaults: { ease: 'power2.inOut' } })
          .fromTo('[data-part="tide"]', { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.5, stagger: 0.04 }, 0)
          .fromTo(mark('ring'), { strokeDasharray: lengthOf, strokeDashoffset: lengthOf }, { strokeDashoffset: 0, duration: 0.7 }, 0.1)
          // Round caps paint a dot at zero length, so keep the strokes hidden until they move.
          .fromTo([mark('ring'), mark('pulse')], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.01, stagger: 0.45 }, 0.12)
          .fromTo(mark('pulse'), { strokeDasharray: lengthOf, strokeDashoffset: lengthOf }, { strokeDashoffset: 0, duration: 0.6 }, 0.55)
          .fromTo(mark('dot'), { scale: 0.4, autoAlpha: 0, transformOrigin: 'center' }, { scale: 1, autoAlpha: 1, duration: 0.45, ease: 'back.out(2.4)' }, 1.05)
          .fromTo('[data-hero-copy] > *', { y: 18, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.55, ease: 'power3.out', stagger: 0.07 }, 0.1)
      })
    },
    { scope: ref },
  )

  return (
    <div ref={ref} className="relative isolate overflow-hidden rounded-xl bg-[#062a33] text-white">
      <CoastLines className="absolute inset-y-0 right-0 -z-10 h-full w-full max-lg:opacity-30 lg:w-[68%] lg:[mask-image:linear-gradient(to_right,transparent,black_45%)]" />
      <div className="flex flex-col justify-between gap-14 p-6 sm:p-10 lg:min-h-[30rem] lg:max-w-[60%]">
        <span data-hero-mark><LogoMark tone="on-dark" className="h-16" title="CityPulse AI mark" /></span>
        <div data-hero-copy>
          <h1 className="text-display">Karachi has a pulse. Everyone should be able to read it.</h1>
          <p className="mt-5 max-w-md text-[1.0625rem] leading-relaxed text-[#b9d3d9]">
            CityPulse AI turns what citizens see on the street into work a department can act on, and shows both sides the result.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild trailingIcon={ArrowRight} className="bg-[#6fd0e3] text-[#04222a]" style={{ '--sweep': '#ffffff' } as React.CSSProperties}>
              <Link to="/design/components">Browse components</Link>
            </Button>
            <Button icon={RotateCcw} variant="ghost" onClick={() => timeline.current?.restart()} className="text-white hover:text-white motion-reduce:hidden" style={{ '--sweep': '#0e3d49' } as React.CSSProperties}>
              Replay the mark
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

const plates = [
  { variant: 'light', name: 'On light', className: 'bg-[#ffffff] text-[#0c2227]', theme: 'light', tone: 'colour' },
  { variant: 'dark', name: 'On harbour', className: 'bg-[#062a33] text-white', theme: 'dark', tone: 'on-dark' },
  { variant: 'mono', name: 'Single colour', className: 'bg-[#f2f6f6] text-[#000000]', theme: 'light', tone: 'mono' },
] as const

function downloadMark(variant: 'light' | 'dark' | 'mono') {
  const url = URL.createObjectURL(new Blob([markSvg(variant)], { type: 'image/svg+xml' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: `citypulse-mark-${variant}.svg` })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  toast.success('Mark downloaded', link.download)
}

const anatomy = [
  { title: 'The ring', body: 'A C for city, left open. The platform is a public channel, not a closed system.' },
  { title: 'The pulse', body: 'A heartbeat drawn in harbour, the colour of everything a person can act on.' },
  { title: 'The signal', body: 'One bougainvillea dot, where a reading leaves the city and reaches someone who can fix it.' },
]

const beat = [
  { title: 'Two beats, then rest', body: 'The mark swells twice, like a heart, every four seconds. It never flashes.' },
  { title: 'The light runs out', body: 'It follows the pulse line from the ring to the dot, and the dot answers: the reading has left.' },
  { title: 'Cyan and blue, only here', body: 'The electric glow belongs to the heartbeat. It is never used for text, buttons or states.' },
  { title: 'Still when asked', body: 'It rests on devices that ask for less motion, and for anybody who stops it. At rest it is the mark above.' },
]

const voice = [
  { yes: 'KWSC assigned a field officer to this drain.', no: 'Your ticket status has been updated.', why: 'Name who is acting and on what.' },
  { yes: 'AI suggests: flooding, 92% sure. Change it if this is wrong.', no: 'Our AI has classified your issue.', why: 'AI suggests, people decide.' },
  { yes: 'Photo is too large. Use one under 10 MB.', no: 'Oops! Something went wrong.', why: 'Say what to do next.' },
]

export default function Brand() {
  return (
    <>
      <Hero />

      <Section title="What the mark says" description="Three parts, each with one job.">
        <Card padded={false} className="grid overflow-hidden md:grid-cols-[1fr_1.3fr]">
          <div className="grid place-items-center bg-sunken p-10"><LogoMark className="h-36" /></div>
          <dl className="divide-y divide-line px-6">
            {anatomy.map((a) => (
              <div key={a.title} className="py-5">
                <dt className="display-face text-h3">{a.title}</dt>
                <dd className="mt-1 text-body text-ink-2">{a.body}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </Section>

      <Section title="The living mark" description="On screen the logo has a heartbeat, everywhere the same. Print and downloads stay still." from="right">
        <Card padded={false} className="grid overflow-hidden md:grid-cols-[1.3fr_1fr]">
          <dl className="divide-y divide-line px-6 max-md:order-last">
            {beat.map((b) => (
              <div key={b.title} className="py-5">
                <dt className="display-face text-h3">{b.title}</dt>
                <dd className="mt-1 text-body text-ink-2">{b.body}</dd>
              </div>
            ))}
          </dl>
          <div data-theme="dark" className="relative grid place-items-center bg-harbour p-14 text-ink">
            <LivingMark tone="on-dark" className="living-large h-32" />
            <HeartbeatSwitch className="absolute right-2 bottom-2" />
          </div>
        </Card>
      </Section>

      <section className="mt-12">
        <Reveal from="left" className="mb-4 max-w-2xl">
          <h2 className="text-h2">Lockups</h2>
          <p className="mt-1 text-body text-ink-2">Keep clear space of half the mark’s height on every side. Never set the mark below 16 px.</p>
        </Reveal>
        <Reveal stagger from="centre" className="grid gap-5 md:grid-cols-3">
          {plates.map((p) => (
            <Card key={p.variant} padded={false} className="overflow-hidden">
              <div data-theme={p.theme} className={cn('grid h-40 place-items-center', p.className)}><Logo still tone={p.tone} /></div>
              <div className="flex items-center justify-between gap-2 border-t border-line py-2 pr-2 pl-4">
                <span className="text-body font-semibold">{p.name}</span>
                <Button size="sm" variant="ghost" icon={Download} aria-label={`Download the ${p.name.toLowerCase()} mark as SVG`} onClick={() => downloadMark(p.variant)}>SVG</Button>
              </div>
            </Card>
          ))}
        </Reveal>
      </section>

      <div className="mt-12 grid items-stretch gap-5 lg:grid-cols-2">
        <Reveal from="left" className="grid">
          <Card className="p-6">
            <CardHeader title="Small sizes" description="The mark holds its shape down to a browser tab." />
            <div className="flex flex-wrap items-end gap-7 text-small text-ink-3">
              {[64, 40, 24, 16].map((px) => (
                <div key={px} className="grid justify-items-center gap-2 text-ink">
                  <img src="/favicon.svg" alt={`App icon at ${px} pixels`} width={px} height={px} />
                  <span className="tabular text-ink-3">{px} px</span>
                </div>
              ))}
            </div>
          </Card>
        </Reveal>
        <Reveal from="right" className="grid">
          <Card className="p-6">
            <CardHeader title="Urdu" description="The name is set in Nastaliq, read right to left, never in a Latin-style Arabic face." />
            <p lang="ur" dir="rtl" className="font-urdu text-right text-[2.25rem] leading-[2.1] font-bold">سٹی پلس کراچی</p>
          </Card>
        </Reveal>
      </div>

      <Section title="Voice" description="Plain, specific and calm. People open this app when something has gone wrong." from="right">
        <Card padded={false} className="divide-y divide-line">
          {voice.map((v) => (
            <div key={v.why} className="grid gap-x-6 gap-y-3 p-5 md:grid-cols-[0.8fr_1.3fr_1fr] md:items-start">
              <h3 className="font-sans text-body font-semibold [font-stretch:100%]">{v.why}</h3>
              <p className="flex gap-2.5"><Check size={19} aria-label="Write" className="mt-0.5 shrink-0 text-success" />{v.yes}</p>
              <p className="flex gap-2.5 text-ink-3"><X size={19} aria-label="Avoid" className="mt-0.5 shrink-0 text-critical" />{v.no}</p>
            </div>
          ))}
        </Card>
      </Section>
    </>
  )
}
