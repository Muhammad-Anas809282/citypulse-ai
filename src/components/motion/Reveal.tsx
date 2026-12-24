import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { cssEase, time } from '@/lib/motion'

type From = 'below' | 'above' | 'left' | 'right' | 'centre'

const starts: Record<From, string> = {
  below: 'translateY(22px)',
  above: 'translateY(-18px)',
  left: 'translateX(-26px)',
  right: 'translateX(26px)',
  centre: 'scale(0.96)',
}

interface RevealProps {
  children: ReactNode
  from?: From
  /** Animate the direct children one after another instead of the block as a whole. */
  stagger?: boolean
  className?: string
}

/**
 * Scroll entrance, played once by the browser itself. Content stays visible without JavaScript and for reduced-motion
 * users, and keyboard focus can reach it before it has appeared.
 */
export function Reveal({ children, from = 'below', stagger = false, className }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const parts = (stagger ? Array.from(el.children) : [el]).filter((part) => part instanceof HTMLElement)
    const show = () => parts.forEach((part) => { part.style.opacity = '' })
    parts.forEach((part) => { part.style.opacity = '0' })
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      watch.disconnect()
      show()
      parts.forEach((part, i) => part.animate(
        [{ opacity: 0, transform: starts[from] }, { opacity: 1, transform: 'none' }],
        { duration: time.slow * 1000, delay: i * 45, easing: cssEase, fill: 'backwards' },
      ))
    }, { rootMargin: '0px 0px -20px 0px' })
    watch.observe(el)
    return () => {
      watch.disconnect()
      show()
    }
  }, [from, stagger])
  return <div ref={ref} className={className}>{children}</div>
}
