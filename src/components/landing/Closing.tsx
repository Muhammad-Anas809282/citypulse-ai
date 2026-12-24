import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { ArrowRight, Play } from 'lucide-react'
import { useRef } from 'react'
import { Link } from 'react-router'
import { demoPath } from '@/config/public'
import { isLive } from '@/lib/mode'
import { Reveal } from '../motion/Reveal'
import { wizardPath } from '../report/paths'
import { Button } from '../ui'
import { NightStreet } from './NightStreet'
import { Column, EnterLink, Part, useDemoDoor } from './parts'

/** The street from the first line of the page, with its lights coming back on. */
export function Closing() {
  const root = useRef<HTMLElement>(null)
  const door = useDemoDoor()
  useGSAP(
    () => {
      gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
        const lamps = gsap.utils.toArray<SVGElement>('[data-lamp]')
        const pairs = Array.from({ length: lamps.length / 2 }, (_, i) => [lamps[2 * i]!, lamps[2 * i + 1]!])
        const lights = gsap.timeline({ scrollTrigger: { trigger: '[data-night]', start: 'top 62%', once: true } })
        gsap.set(lamps, { opacity: 0 })
        // Each one catches, drops out and catches again, the way tube lights do.
        pairs.forEach((pair, i) => lights.to(pair, { keyframes: { opacity: [0, 0.85, 0.15, 1] }, duration: 0.55, ease: 'none' }, i * 0.2))
        gsap.from('[data-night]', { yPercent: 12, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'bottom bottom', scrub: 0.5 } })
      })
    },
    { scope: root },
  )
  return (
    <Part ref={root} label="Get started" data-theme="dark" className="relative isolate overflow-hidden bg-harbour pt-20 pb-0 text-ink sm:pt-28 sm:pb-0">
      <Column>
        <Reveal from="left"><h2 className="max-w-[14ch] text-hero">Which street would you fix first?</h2></Reveal>
        <Reveal from="right" className="mt-9 flex flex-wrap items-center gap-3">
          <Button asChild size="lg" trailingIcon={ArrowRight}><EnterLink to={wizardPath()}>Report a problem</EnterLink></Button>
          {!isLive && <Button size="lg" variant="secondary" onClick={door.citizen} className="bg-harbour">Continue as Ayesha</Button>}
          <Button asChild size="lg" variant="ghost" icon={Play}><Link to={demoPath}>Watch the 3-minute demo</Link></Button>
          {!isLive && <p className="basis-full pt-1 text-small text-ink-3">Ayesha is a fictional resident of Gulshan-e-Iqbal, with reports and alerts already in place.</p>}
        </Reveal>
      </Column>
      <div data-night className="-mt-6 sm:-mt-16"><NightStreet className="h-72 w-full sm:h-[26rem] lg:h-[32rem]" /></div>
    </Part>
  )
}
