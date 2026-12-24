import { useRef, type PointerEvent } from 'react'
import { cssEase } from './motion'
import { isDismissed } from './snap'
import { widths } from './useMedia'

/**
 * Lets a sheet be pulled down by its head to close it. Phones only: on wider screens the same thing is a dialog or a
 * side panel, and stays where it is. Spread the handlers on the head, and give `closer` to the button that closes.
 */
export function usePullDown() {
  const closer = useRef<HTMLButtonElement>(null)
  const pull = useRef<{ sheet: HTMLElement; from: number; y: number; at: number; speed: number } | null>(null)

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (!e.isPrimary || (e.target as Element).closest('button, a, input') || !window.matchMedia(widths.card).matches) return
    const sheet = e.currentTarget.closest<HTMLElement>('[role=dialog]')
    if (!sheet) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pull.current = { sheet, from: e.clientY, y: 0, at: e.timeStamp, speed: 0 }
  }
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const p = pull.current
    if (!p || !e.isPrimary) return
    const y = Math.max(0, e.clientY - p.from)
    if (e.timeStamp > p.at) p.speed = (y - p.y) / (e.timeStamp - p.at)
    p.y = y
    p.at = e.timeStamp
    p.sheet.style.transform = `translateY(${y}px)`
  }
  const finish = (e: PointerEvent<HTMLElement>, given: boolean) => {
    const p = pull.current
    if (!p || !e.isPrimary) return
    pull.current = null
    p.sheet.style.transform = ''
    // A finger that stopped before letting go did not flick.
    const speed = e.timeStamp - p.at > 80 ? 0 : p.speed
    if (given && isDismissed(p.y, speed, p.sheet.offsetHeight)) {
      p.sheet.style.setProperty('--pulled', `${p.y}px`)
      closer.current?.click()
    } else if (p.y) p.sheet.animate([{ transform: `translateY(${p.y}px)` }, { transform: 'none' }], { duration: 200, easing: cssEase })
  }
  return {
    closer,
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: PointerEvent<HTMLElement>) => finish(e, true),
    onPointerCancel: (e: PointerEvent<HTMLElement>) => finish(e, false),
  }
}
