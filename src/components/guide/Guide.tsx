import { useEffect, useLayoutEffect, useRef } from 'react'
import { hold, next, play } from '@/app/guide/player'
import { story } from '@/config/story'
import { cn } from '@/lib/cn'
import { useGuide, useRun } from '@/store/guide'
import { useUi } from '@/store/ui'
import { Dock } from './Dock'
import { Ending } from './Ending'
import { Pointer } from './Pointer'

/** Keys that move focus or are half of a shortcut. Pressing one is not taking over. */
const harmless = ['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'Escape', 'PageUp', 'PageDown']

/** Gives the strip its room, and takes it back when the guide closes. */
function useRoom(dock: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const root = document.documentElement
    const watch = new ResizeObserver(() => root.style.setProperty('--guide', `${dock.current?.offsetHeight ?? 0}px`))
    watch.observe(dock.current!)
    return () => {
      watch.disconnect()
      root.style.removeProperty('--guide')
    }
  }, [dock])
}

/** The viewer always goes first: when they use the app, or look away, the guide waits. */
function useManners() {
  useEffect(() => {
    const ours = (e: Event) => e.target instanceof Element && e.target.closest('[data-guide]')
    const pointed = (e: PointerEvent) => { if (e.isTrusted && !ours(e)) hold('yours') }
    const typed = (e: KeyboardEvent) => {
      if (!e.isTrusted) return
      const { status } = useGuide.getState()
      if ((e.ctrlKey || e.metaKey) && e.key === '.') {
        e.preventDefault()
        return status === 'playing' ? hold('asked') : play()
      }
      // What a presentation clicker sends. A slider keeps the key, because there it means ten steps.
      if (e.key === 'PageDown' && !(e.target instanceof Element && e.target.closest('[role=slider]'))) {
        e.preventDefault()
        return next()
      }
      if (!ours(e) && !harmless.includes(e.key) && !e.ctrlKey && !e.metaKey) hold('yours')
    }
    const hidden = () => { if (document.hidden) hold('hidden') }
    document.addEventListener('pointerdown', pointed, true)
    document.addEventListener('keydown', typed, true)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      document.removeEventListener('pointerdown', pointed, true)
      document.removeEventListener('keydown', typed, true)
      document.removeEventListener('visibilitychange', hidden)
      // Gone for the public site, where there is nothing to press. React may also just be putting this back together.
      setTimeout(() => { if (!document.querySelector('[data-guide-dock]')) hold('yours') }, 0)
    }
  }, [])
}

/** The guided demo while it is open: its strip, its pointer, and the last card. */
export default function Guide() {
  const dock = useRef<HTMLElement>(null)
  const collapsed = useUi((s) => s.sidebarCollapsed)
  const { status, at, shown } = useRun()
  useRoom(dock)
  useManners()
  const step = story[at]!
  const beside = cn('md:left-18', !collapsed && 'lg:left-66')
  return (
    <>
      <Pointer />
      {status === 'finished' && shown === null && (
        <div data-guide className={cn('pointer-events-none fixed inset-x-0 bottom-(--guide) z-65 grid justify-items-center p-3 sm:p-5', beside)}><div className="pointer-events-auto w-full max-w-2xl"><Ending /></div></div>
      )}
      <aside ref={dock} data-guide data-guide-dock aria-label="Guided demo" className={cn('pointer-events-auto fixed inset-x-0 bottom-0 z-65 border-side-line bg-side text-side-ink transition-[left] duration-200 ease-out md:border-l', beside)}>
        {/* Read once for each step. It also keeps the guide within reach of a screen reader while a dialog is open. */}
        <p aria-live="polite" className="sr-only">{status === 'finished' ? 'The demo is finished.' : `Step ${at + 1} of ${story.length}. ${step.title}. ${step.says}`}</p>
        <Dock />
      </aside>
    </>
  )
}
