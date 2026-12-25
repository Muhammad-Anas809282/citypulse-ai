import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import * as observer from 'gsap/Observer'
import { ScrollSmoother } from 'gsap/ScrollSmoother'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'
import { useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigationType } from 'react-router'
import { SignInPrompt } from '@/components/community/SignInPrompt'
import { Toaster, TooltipProvider } from '@/components/ui'
import { SiteContext, type Site } from './site'

gsap.registerPlugin(useGSAP, ScrollTrigger, ScrollSmoother, SplitText)

/**
 * Where each visit was left, so Back returns there. The router's own memory acts once, at a moment when
 * this page is still too short, and it argues with links to a section.
 */
const leftAt = new Map<string, number>()

/**
 * GSAP 3.15 never takes the wrapper of a killed smoother out of two lists of its own, and the wrapper holds the whole
 * page that was left. Every visit to a public page stayed in memory. If a later version has no such lists, this does nothing.
 */
function letGoOf(wrapper: Element | null) {
  const { _proxies, _scrollers } = observer as unknown as { _proxies?: unknown[]; _scrollers?: unknown[] }
  // Each entry is followed by what belongs to it: one item in the first list, two in the second.
  for (const [list, length] of [[_proxies, 2], [_scrollers, 3]] as const) {
    const at = list?.indexOf(wrapper) ?? -1
    if (at >= 0) list!.splice(at, length)
  }
  // The last smoother is also held by a mark on the window. The next one makes its own.
  for (const mark of ['_scrollTop', '_scrollLeft']) Reflect.deleteProperty(window, mark)
}

/** Room for the fixed header above a section. */
const HEADER = 72
/** How long a link keeps its section in place while the page above it loads. */
const FOLLOW = 5000
const wantsSmooth = '(min-width: 64rem) and (pointer: fine) and (prefers-reduced-motion: no-preference)'

/** The frame around every public page: header, eased scrolling on large screens, and one pause for everything that moves. */
export function SitePage({ header, children }: { header: ReactNode; children: ReactNode }) {
  const wrapper = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const smoother = useRef<ScrollSmoother | null>(null)
  const [smooth, setSmooth] = useState(() => window.matchMedia(wantsSmooth).matches)
  // Triggers measure against the smoother, so sections wait until it exists.
  const [ready, setReady] = useState(false)
  const [paused, setPaused] = useState(false)
  const reduced = useReducedMotion() ?? false
  // The logo has its own switch too. This one covers everything on the page, so the logo rests with the rest.
  useEffect(() => {
    document.documentElement.toggleAttribute('data-paused', paused)
    return () => document.documentElement.removeAttribute('data-paused')
  }, [paused])
  const { hash, key } = useLocation()
  const cameBack = useNavigationType() === 'POP'

  useEffect(() => {
    const query = window.matchMedia(wantsSmooth)
    const change = () => setSmooth(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])

  useLayoutEffect(() => {
    const box = wrapper.current
    // On a busy computer the page must catch up with the scroll bar at once, not in slow motion.
    if (smooth) gsap.ticker.lagSmoothing(0)
    if (smooth) smoother.current = ScrollSmoother.create({ wrapper: wrapper.current!, content: content.current!, smooth: 0.6 })
    setReady(true)
    return () => {
      setReady(false)
      if (smoother.current) {
        letGoOf(box)
        smoother.current.kill()
      }
      smoother.current = null
      gsap.ticker.lagSmoothing(500, 33)
    }
  }, [smooth])

  // Maps, fonts and open answers change the height of the page, which would leave triggers in the wrong place.
  useEffect(() => {
    let timer = 0
    let height = 0
    const watch = new ResizeObserver(([entry]) => {
      const next = Math.round(entry!.contentRect.height)
      if (next === height) return
      height = next
      clearTimeout(timer)
      timer = window.setTimeout(() => ScrollTrigger.refresh(), 180)
    })
    if (content.current) watch.observe(content.current)
    return () => {
      clearTimeout(timer)
      watch.disconnect()
    }
  }, [ready])

  const letGo = useRef<() => void>(() => undefined)
  /**
   * Goes somewhere and stays there while maps and figures above are still loading and pushing the page down.
   * Lets go once it holds still, or as soon as the person moves by themselves.
   */
  const hold = useCallback((target: () => number, glide: boolean) => {
    const move = () => {
      if (smoother.current) smoother.current.scrollTo(target(), glide)
      else window.scrollTo({ top: target(), behavior: glide ? 'smooth' : 'auto' })
    }
    const at = () => -content.current!.getBoundingClientRect().top
    letGo.current()
    move()
    let last = Infinity
    const timer = window.setInterval(() => {
      const gap = target() - at()
      if (Math.abs(gap) > 3 && Math.abs(gap - last) < 1) move()
      last = gap
    }, 220)
    const own = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
    const stop = () => {
      clearInterval(timer)
      clearTimeout(end)
      own.forEach((name) => window.removeEventListener(name, stop))
    }
    const end = window.setTimeout(stop, FOLLOW)
    own.forEach((name) => window.addEventListener(name, stop, { passive: true }))
    letGo.current = stop
  }, [])
  const show = useCallback((id: string, glide: boolean) => {
    const section = document.getElementById(id)
    if (!section) return
    // Measured against the content, because eased scrolling lets the picture run behind the scroll bar.
    hold(() => section.getBoundingClientRect().top - content.current!.getBoundingClientRect().top - HEADER, glide)
    // Keyboard and screen reader users arrive too, not only the picture.
    section.focus({ preventScroll: true })
  }, [hold])

  const goTo = useCallback((id: string) => {
    history.replaceState(history.state, '', `#${id}`)
    show(id, !reduced)
  }, [show, reduced])

  // Where to begin: the section in the link, where the person left off, or the top.
  const first = useRef({ id: hash.slice(1), at: cameBack ? leftAt.get(key) : undefined })
  useEffect(() => {
    const { id, at } = first.current
    if (!ready || (!id && !at)) return
    first.current = { id: '', at: undefined }
    const timer = setTimeout(() => (at ? hold(() => at, false) : show(id, false)), 120)
    return () => clearTimeout(timer)
  }, [ready, show, hold])

  const place = useRef(0)
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    const keep = () => { place.current = window.scrollY }
    window.addEventListener('scroll', keep, { passive: true })
    return () => {
      window.removeEventListener('scroll', keep)
      leftAt.set(key, place.current)
      letGo.current()
      // The next screen may have no scroll memory of its own, and must not open halfway down.
      window.scrollTo(0, 0)
    }
  }, [key])

  const site = useMemo((): Site => ({ goTo, still: reduced || paused, paused, setPaused }), [goTo, reduced, paused])
  return (
    <SiteContext.Provider value={site}>
      <TooltipProvider>
        <a href="#main" className="fixed top-2 left-2 z-90 -translate-y-20 rounded-md bg-primary px-4 py-2.5 font-semibold text-on-primary focus:translate-y-0">Skip to content</a>
        {header}
        <div ref={wrapper}>
          <div ref={content}>{ready && children}</div>
        </div>
        <SignInPrompt />
        <Toaster />
      </TooltipProvider>
    </SiteContext.Provider>
  )
}
