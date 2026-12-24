import { Dialog } from 'radix-ui'
import { lazy, Suspense, useEffect, useMemo } from 'react'
import { useReturnFocus } from '@/lib/useReturnFocus'
import { useUi } from '@/store/ui'
import { Skeleton } from '../ui/Feedback'

export const loadPalette = () => import('./PaletteBody')
const PaletteBody = lazy(loadPalette)

/** Opened from the top bar or with Ctrl/Cmd + K. No entrance motion: it is a keyboard tool. */
export function CommandPalette() {
  const { searchOpen, setSearchOpen } = useUi()
  const focus = useReturnFocus()
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen(!useUi.getState().searchOpen)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setSearchOpen])
  const close = useMemo(() => () => setSearchOpen(false), [setSearchOpen])
  return (
    <Dialog.Root open={searchOpen} onOpenChange={setSearchOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-60 bg-scrim/55" />
        <Dialog.Content {...focus} aria-describedby="" className="fixed inset-x-4 top-[12vh] z-60 max-sm:top-3 mx-auto max-w-xl overflow-hidden rounded-xl border border-line bg-surface shadow-float outline-none">
          <Dialog.Title className="sr-only">Search</Dialog.Title>
          <Suspense fallback={<div role="status" aria-label="Loading search" className="grid gap-3 p-4"><Skeleton className="h-8" /><Skeleton className="h-40" /></div>}><PaletteBody close={close} /></Suspense>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
