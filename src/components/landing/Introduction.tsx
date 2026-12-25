import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { SplitText } from 'gsap/SplitText'
import { useRef } from 'react'
import type { DrawnMedia } from '@/domain/types'
import { isLive } from '@/lib/mode'
import { BeforeAfter } from '../media/BeforeAfter'
import { Column, Part } from './parts'

const before: DrawnMedia = { id: 'site-before', kind: 'image', scene: 'flood', light: 'rain', seed: 249, alt: 'A flooded Karachi street in the rain, with a stranded car' }
const after: DrawnMedia = { ...before, id: 'site-after', light: 'day', fixed: true, alt: 'The same street after the drain was cleared, dry and open' }

/** What the product is, in three sentences that light up as they are read, then the promise as a picture. */
export function Introduction() {
  const root = useRef<HTMLElement>(null)
  useGSAP(
    () => {
      gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
        const text = SplitText.create('[data-statement]', { type: 'words' })
        gsap.from(text.words, { opacity: 0.28, stagger: 0.06, ease: 'none', scrollTrigger: { trigger: '[data-statement]', start: 'top 78%', end: 'bottom 52%', scrub: 0.4 } })
        gsap.from('[data-street]', { clipPath: 'inset(12% 22% 12% 22% round 20px)', scale: 1.06, ease: 'none', scrollTrigger: { trigger: '[data-street]', start: 'top 92%', end: 'top 22%', scrub: 0.4 } })
        return () => text.revert()
      })
    },
    { scope: root },
  )
  return (
    <Part ref={root} label="What CityPulse AI is" className="border-t border-line bg-surface pb-0 sm:pb-0">
      <Column>
        <p data-statement className="display-face max-w-[24ch] text-title sm:max-w-[27ch]">
          When a road floods in Karachi, people tell a neighbour, a shopkeeper and the family group chat. Then everyone waits. CityPulse AI gives the problem one public page, sends it to the people whose job it is, and starts a clock.
        </p>
      </Column>
      {/* The picture starts a little larger than the page. Clip, not hide, so nothing here becomes a scroll box. */}
      <figure className="mt-16 overflow-x-clip sm:mt-24">
        <div data-street className="[clip-path:inset(0_round_0)]"><BeforeAfter before={before} after={after} className="aspect-4/5 rounded-none sm:aspect-16/9 lg:aspect-auto lg:h-[min(46rem,88vh)]" /></div>
        <figcaption className="mx-auto max-w-[88rem] px-4 py-5 text-small text-ink-3 sm:px-8">Drag across the picture: one street, before and after the drain was cleared. {isLive ? 'Drawn for this site.' : 'Drawn for this demo.'}</figcaption>
      </figure>
    </Part>
  )
}
