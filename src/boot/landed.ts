import { useEffect } from 'react'

/** The first screen is in place, so the loading screen gives way. Safe to call as often as you like. */
export function landed() {
  const boot = document.getElementById('boot') as (HTMLElement & { leave?: () => void }) | null
  // Without its styles the app cannot be used. The loading screen has already said so, and offers to try again.
  if (!boot || boot.dataset.state === 'done' || 'bare' in boot.dataset) return
  boot.dataset.state = 'done'
  const gone = () => {
    boot.leave?.()
    boot.remove()
  }
  // Everything was there before the browser had drawn anything, so there is nothing to fade.
  if (!performance.getEntriesByName('first-paint').length) return gone()
  boot.animate({ opacity: [1, 0] }, { duration: 320, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }).onfinish = gone
  // A tab in the background may never run the animation.
  setTimeout(gone, 600)
}

/** Put beside a screen, inside its Suspense, so it acts when the screen is really there. */
export function Landed() {
  useEffect(landed, [])
  return null
}
