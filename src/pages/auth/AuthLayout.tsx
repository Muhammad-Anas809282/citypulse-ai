import { motion, useReducedMotion } from 'motion/react'
import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router'
import { HeartbeatSwitch } from '@/components/brand/HeartbeatSwitch'
import { Logo } from '@/components/brand/Logo'
import { Scene } from '@/components/media/Scene'
import { ThemeSwitch } from '@/components/shell/ThemeSwitch'
import { Toaster } from '@/components/ui'
import type { DrawnMedia } from '@/domain/types'
import { cn } from '@/lib/cn'

const street: DrawnMedia = { id: 'auth-street', kind: 'image', scene: 'streetlight', light: 'night', seed: 133, alt: '' }
const art = 'absolute inset-y-0 -right-[12%] h-full w-auto aspect-8/5 max-lg:inset-x-0 max-lg:right-auto max-lg:w-full max-lg:aspect-auto'

/** Two streetlights that were reported out come back on. The product in one gesture. */
function RepairedStreet() {
  const reduced = useReducedMotion()
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden">
      <div className={art}><Scene media={street} /></div>
      <motion.div
        className={art}
        initial={{ opacity: 0 }}
        animate={{ opacity: reduced ? 1 : [0, 0.7, 0.2, 1] }}
        transition={reduced ? { duration: 0.4 } : { delay: 0.7, duration: 0.9, times: [0, 0.18, 0.4, 1], ease: 'easeOut' }}
      >
        <Scene media={{ ...street, fixed: true }} />
      </motion.div>
      <div className="absolute inset-x-0 bottom-0 h-3/4 bg-linear-to-t from-side from-25% to-transparent" />
    </div>
  )
}

/** `steady` keeps the top of the content in place while its height changes from step to step. */
export function AuthLayout({ title, aside, steady, children }: { title: string; aside: ReactNode; steady?: boolean; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · CityPulse AI`
  }, [title])
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="relative isolate flex flex-col justify-between gap-16 overflow-hidden bg-side p-5 text-side-ink sm:p-8 lg:sticky lg:top-0 lg:h-dvh lg:p-10">
        <RepairedStreet />
        <Link to="/" aria-label="CityPulse AI, public site" className="relative w-fit rounded-sm focus-visible:outline-side-accent"><Logo size="sm" tone="on-dark" /></Link>
        <div className="relative">{aside}</div>
      </div>
      <div className="flex flex-col p-4 sm:p-6">
        <div className="flex items-center justify-end gap-1"><HeartbeatSwitch /><ThemeSwitch /></div>
        <main className={cn('mx-auto flex w-full max-w-lg flex-1 flex-col py-8', steady ? 'lg:pt-[10vh]' : 'justify-center')}>{children}</main>
      </div>
      <Toaster />
    </div>
  )
}
