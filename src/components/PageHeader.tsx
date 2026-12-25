import { isValidElement, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Reveal } from './motion/Reveal'
import { DemoTag } from './ui/Badge'

/** On a phone a "Demo data" tag stands beside the title. Anything wider goes under the words, as buttons do. */
export function PageHeader({ title, description, aside }: { title: string; description?: string; aside?: ReactNode }) {
  const tag = isValidElement(aside) && aside.type === DemoTag
  return (
    <Reveal from="above" className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:items-center max-sm:gap-x-3 max-sm:gap-y-2">
      <div className="max-w-2xl max-sm:contents">
        <h1 className={cn('text-h1', !tag && 'max-sm:col-span-2')}>{title}</h1>
        {description && <p className="mt-2 text-[1.0625rem] leading-relaxed text-ink-2 max-sm:col-span-2 max-sm:row-start-2 max-sm:mt-0">{description}</p>}
      </div>
      {aside && <div className={tag ? 'max-sm:col-start-2 max-sm:row-start-1' : 'max-sm:col-span-2 max-sm:mt-1'}>{aside}</div>}
    </Reveal>
  )
}

export function Section({ id, title, description, children, from }: { id?: string; title: string; description?: string; children: ReactNode; from?: 'below' | 'left' | 'right' | 'centre' }) {
  return (
    <section id={id} className="mt-12 first:mt-0">
      <Reveal from="left" className="mb-4 max-w-2xl">
        <h2 className="text-h2">{title}</h2>
        {description && <p className="mt-1 text-body text-ink-2">{description}</p>}
      </Reveal>
      <Reveal from={from}>{children}</Reveal>
    </section>
  )
}
