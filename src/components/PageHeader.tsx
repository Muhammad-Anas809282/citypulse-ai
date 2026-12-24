import type { ReactNode } from 'react'
import { Reveal } from './motion/Reveal'

export function PageHeader({ title, description, aside }: { title: string; description?: string; aside?: ReactNode }) {
  return (
    <Reveal from="above" className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="max-w-2xl">
        <h1 className="text-h1">{title}</h1>
        {description && <p className="mt-2 text-[1.0625rem] leading-relaxed text-ink-2">{description}</p>}
      </div>
      {aside}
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
