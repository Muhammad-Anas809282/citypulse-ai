import { create } from 'zustand'
import { cast, storyReport } from '@/data/story'
import type { MediaAsset, Role } from '@/domain/types'
import { useDraft } from '@/store/draft'
import { useSession } from '@/store/session'
import { router } from '../router'
import type { Clock } from './clock'

/** Something a person would name on the screen. */
export interface Target {
  role: 'button' | 'link' | 'radio' | 'checkbox' | 'textbox' | 'heading' | 'region' | 'item' | 'popup' | 'text'
  /** The name a screen reader would say, whole or in part. */
  name: string | RegExp
  /** Take the closest thing around it that matches this, such as the card a heading belongs to. */
  around?: string
  /** What to call it when it cannot be found and `name` is a pattern. */
  say?: string
}

/** Thrown when something is not on the screen. The guide shows its words. */
export class Lost extends Error {}

/* ---------- The pointer that is drawn over the app ---------- */

interface PointerState {
  on: boolean
  x: number
  y: number
  down: boolean
  /** A photo on its way into the app. */
  carry: MediaAsset | null
  /** What the ring is around. */
  ring: Element | null
}
export const noPointer: PointerState = { on: false, x: 0, y: 0, down: false, carry: null, ring: null }
export const usePointer = create<PointerState>()(() => noPointer)
/** How long the pointer takes to get somewhere, in milliseconds. The same number as in its style. */
export const TRAVEL = 550

/* ---------- Finding things ---------- */

const selectors: Record<Target['role'], string> = {
  button: 'button, [role=button]',
  link: 'a[href]',
  radio: '[role=radio]',
  checkbox: '[role=checkbox]',
  textbox: 'input, textarea',
  heading: 'h1, h2, h3, h4',
  region: 'section[aria-label], aside[aria-label], [role=dialog]',
  item: 'li, article',
  popup: '.leaflet-popup section',
  text: 'span, p',
}
const clean = (text: string) => text.replace(/\s+/g, ' ').trim()

function nameOf(el: Element): string {
  const own = el.getAttribute('aria-label')
  if (own) return clean(own)
  const by = el.getAttribute('aria-labelledby')
  if (by) return clean(by.split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' '))
  const label = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)
  return clean((label ? label.textContent : el.textContent) ?? '')
}
const matches = (name: string, wanted: string | RegExp) => (typeof wanted === 'string' ? name === wanted : wanted.test(name))

/** Drawn, reachable, and part of the app rather than of the guide. */
function usable(el: Element): boolean {
  if (el.closest('[data-guide], [inert], [aria-hidden=true], :disabled, [data-disabled]')) return false
  const { width, height } = el.getBoundingClientRect()
  return width > 0 && height > 0 && getComputedStyle(el).visibility !== 'hidden'
}

export function look({ role, name, around }: Target): HTMLElement | null {
  // The newest layer first: what is in an open dialog lies above the same words on the page.
  const all = [...document.querySelectorAll<HTMLElement>(selectors[role])].reverse().filter((el) => matches(nameOf(el), name) && usable(el))
  const layer = all.find((el) => el.closest('[role=dialog]'))
  const found = layer ?? all.at(-1)
  return (around ? found?.closest<HTMLElement>(around) : found) ?? null
}
const words = ({ name, say }: Target) => say ?? (typeof name === 'string' ? `“${name}”` : 'something on this screen')

const loading = () => Boolean(document.querySelector('#main [role=status][aria-label^="Loading"]'))
const arrived = (path: string) => {
  const to = new URL(path, window.location.origin)
  return window.location.pathname === to.pathname && !loading() && Boolean(document.querySelector('#main h1'))
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Signs in the person who plays this part. */
export function sitAs(role: Role) {
  const session = useSession.getState()
  if (role === 'citizen') session.signIn(cast.citizen)
  else if (role === 'official') session.signInStaff(cast.official)
  else session.signInAdmin(cast.admin)
}

/* ---------- What a step may do ---------- */

export function createStage(clock: Clock) {
  const { turn, beat, rest } = clock

  /** Waits for something to be true. Gives up with a reason, so the viewer is never left with a frozen screen. */
  const until = async (test: () => unknown, missing: string, seconds = 12) => {
    const limit = clock.spent + seconds * 1000
    for (;;) {
      await turn()
      if (test()) return
      if (clock.spent > limit) throw new Lost(missing)
      await beat()
    }
  }
  const find = async (target: Target, seconds?: number) => {
    let el: HTMLElement | null = null
    await until(() => (el = look(target)), words(target), seconds)
    return el!
  }

  /** Scrolls it to the middle of what can be seen, and waits for it to lie still. */
  const bring = async (el: HTMLElement) => {
    const roof = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
    const floor = document.querySelector('[data-guide-dock]')?.getBoundingClientRect().top ?? window.innerHeight
    const { top, bottom, height } = el.getBoundingClientRect()
    if (top < roof + 12 || bottom > floor - 12) el.scrollIntoView({ block: height > (floor - roof) * 0.8 ? 'start' : 'center', behavior: calm() || clock.hurried ? 'auto' : 'smooth' })
    let last = NaN
    for (let still = 0, tries = 0; still < 2 && tries < 25; tries++) {
      await beat(50)
      const now = el.getBoundingClientRect().top
      still = Math.abs(now - last) < 1 ? still + 1 : 0
      last = now
    }
  }
  const middle = (el: Element) => {
    const { left, top, width, height } = el.getBoundingClientRect()
    return { x: left + width / 2, y: top + height / 2 }
  }

  /** The pointer comes out of the guide, and goes on from wherever it was after that. */
  const enter = async (carry: MediaAsset | null = null) => {
    if (usePointer.getState().on) return
    const dock = document.querySelector('[data-guide-dock]')?.getBoundingClientRect()
    const from = dock ? { x: dock.left + dock.width / 2, y: dock.top + 10 } : { x: window.innerWidth / 2, y: window.innerHeight }
    usePointer.setState({ on: false, carry, ...from })
    await rest(60)
  }

  /** Draws attention to something. */
  const point = async (target: Target, seconds?: number) => {
    const el = await find(target, seconds)
    if (clock.hurried) return el
    await bring(el)
    usePointer.setState({ ring: el, on: false })
    return el
  }

  /** Goes to a control, shows where, and presses it as a person would. */
  const press = async (target: Target, seconds?: number) => {
    let el = await find(target, seconds)
    if (!clock.hurried) {
      await bring(el)
      // The screen may have been drawn again while it scrolled.
      if (!el.isConnected) el = await find(target, seconds)
      await enter()
      usePointer.setState({ on: true, ring: el, ...middle(el) })
      await rest(TRAVEL + 80)
      usePointer.setState({ down: true })
      await rest(140)
      if (!el.isConnected) el = await find(target, seconds)
    }
    await turn()
    // A real press moves focus first, and dialogs give it back to whatever had it.
    if (!document.activeElement?.closest('[data-guide]')) el.focus({ preventScroll: true })
    el.click()
    usePointer.setState({ down: false, ring: null })
    await rest(260)
  }

  const go = async (path: string) => {
    usePointer.setState(noPointer)
    const here = window.location.pathname + window.location.search
    if (here !== path) await router.navigate(path)
    await until(() => arrived(path), 'the next screen', 20)
  }

  return {
    clock, turn, rest, until, find, point, press, go,

    /** Looks through someone else's eyes, starting on one of their screens. */
    as: async (role: Role, path: string) => {
      usePointer.setState(noPointer)
      sitAs(role)
      // In the same breath, so the old screen is never shown to the new person.
      await router.navigate(path, { flushSync: true })
      await until(() => arrived(path), 'the next screen', 20)
    },

    /** Carries the photo from the guide to the place where photos go. */
    drop: async () => {
      const photo: MediaAsset = { ...storyReport.photo, id: crypto.randomUUID() }
      const place = await find({ role: 'heading', name: 'Show us the problem', around: '[class*="border-dashed"]' })
      if (!clock.hurried) {
        await bring(place)
        usePointer.setState(noPointer)
        await enter(photo)
        usePointer.setState({ on: true })
        await rest(420)
        usePointer.setState({ ring: place, ...middle(place) })
        await rest(TRAVEL + 260)
      }
      useDraft.getState().addMedia([photo])
      usePointer.setState(noPointer)
      await rest(300)
    },

    /** Writes the words a few letters at a time. */
    type: async (target: Target, text: string) => {
      const box = await point(target)
      const from = text.startsWith(useDraft.getState().body) ? useDraft.getState().body.length : 0
      for (let n = from; n < text.length && !clock.hurried; n += 4) {
        useDraft.getState().update({ body: text.slice(0, n) })
        await rest(45)
      }
      useDraft.getState().update({ body: text })
      usePointer.setState({ ring: null })
      return box
    },
  }
}
export type Stage = ReturnType<typeof createStage>
