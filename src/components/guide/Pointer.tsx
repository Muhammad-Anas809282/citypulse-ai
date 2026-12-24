import { useEffect, useRef } from 'react'
import { TRAVEL, usePointer } from '@/app/guide/stage'
import { cn } from '@/lib/cn'
import { MediaImage } from '../media/MediaImage'

/** Follows what the ring is around, frame by frame, because the page under it scrolls and moves. */
function Ring({ around }: { around: Element }) {
  const ring = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let frame = 0
    const follow = () => {
      const el = ring.current
      if (el) {
        const { left, top, width, height } = around.getBoundingClientRect()
        const dock = document.querySelector('[data-guide-dock]')?.getBoundingClientRect().top ?? window.innerHeight
        // Never drawn over the guide itself, however tall the thing is.
        const end = Math.min(top + height, dock - 6)
        const seen = around.isConnected && width > 0 && end > top
        el.style.opacity = seen ? '1' : '0'
        el.style.transform = `translate(${left - 4}px, ${top - 4}px)`
        el.style.width = `${width + 8}px`
        el.style.height = `${Math.max(0, end - top + 8)}px`
        el.style.borderRadius = `${Math.min(24, (parseFloat(getComputedStyle(around).borderTopLeftRadius) || 6) + 4)}px`
      }
      frame = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [around])
  return <div ref={ring} className="guide-ring absolute top-0 left-0" />
}

/** The hand of the guide: a pointer that goes where a person would press, and a ring around what matters. Over the app and its dialogs, under the guide itself. */
export function Pointer() {
  const { on, x, y, down, carry, ring } = usePointer()
  return (
    <div data-guide aria-hidden className="pointer-events-none fixed inset-0 z-60 overflow-hidden">
      {ring && <Ring around={ring} />}
      <div className={cn('absolute top-0 left-0 ease-in-out', on ? 'opacity-100' : 'opacity-0')} style={{ transform: `translate(${x}px, ${y}px)`, transitionProperty: 'transform, opacity', transitionDuration: on ? `${TRAVEL}ms, 180ms` : '0ms, 180ms' }}>
        {carry && <div className="absolute -top-14 left-3 w-36 rotate-3 overflow-hidden rounded-md border-2 border-white shadow-float aspect-8/5"><MediaImage media={carry} /></div>}
        {down && <span className="guide-press absolute -top-6 -left-6 size-12 rounded-full" />}
        <svg viewBox="0 0 28 32" className={cn('absolute -top-0.5 -left-1 h-8 w-7 origin-top-left transition-transform duration-120 pointer-coarse:hidden', down && 'scale-85')}>
          <path d="M3 2.5v22.6l6.1-5.6 4 9.2 4.7-2-4-9.1h8.4z" fill="#ffffff" stroke="#04181d" strokeWidth={2.2} strokeLinejoin="round" />
        </svg>
        <span className={cn('absolute -top-5 -left-5 hidden size-10 rounded-full border-3 border-white bg-[#04181d]/45 shadow-float transition-transform duration-120 pointer-coarse:block', down && 'scale-80')} />
      </div>
    </div>
  )
}
