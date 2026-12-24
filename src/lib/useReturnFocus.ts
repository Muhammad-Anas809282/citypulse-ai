import { useRef } from 'react'

/**
 * For Radix dialogs opened from code: Radix only remembers its own trigger, so remember ours. When what opened it is
 * gone, such as a search result, or when it led to another screen, focus goes to the screen instead of getting lost.
 */
export function useReturnFocus() {
  const opener = useRef<HTMLElement | null>(null)
  const openedAt = useRef('')
  return {
    onOpenAutoFocus: () => {
      opener.current = document.activeElement as HTMLElement | null
      openedAt.current = window.location.pathname
    },
    onCloseAutoFocus: (event: Event) => {
      const known = opener.current?.isConnected && opener.current !== document.body && openedAt.current === window.location.pathname
      const back = known ? opener.current : document.getElementById('main')
      if (!back) return
      event.preventDefault()
      back.focus({ preventScroll: true })
    },
  }
}
