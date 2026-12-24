import { story } from '@/config/story'
import { isDone, type StoryMoment } from '@/domain/story'
import { useCity } from '@/store/city'
import { freshRun, useGuide, type HoldReason } from '@/store/guide'
import { useToasts } from '@/store/toast'
import { resetDemo } from '../demo'
import { router } from '../router'
import { createClock, Stopped } from './clock'
import { factsNow, figuresNow } from './facts'
import { rehearse } from './rehearse'
import { resultOf, script } from './script'
import { createStage, Lost, noPointer, sitAs, usePointer, type Stage } from './stage'

const get = useGuide.getState
const set = useGuide.setState
const LAST = story.length - 1

let clock = createClock()
/** True while a step is waiting in the middle and can simply go on. */
let alive = false

const stopClock = () => {
  clock.stop()
  alive = false
  usePointer.setState(noPointer)
}

/** Counts the city, once its readings are there. */
async function count(stage: Stage, moment: StoryMoment) {
  await stage.until(() => useCity.getState().status === 'ready', 'the city’s readings', 20)
  set((g) => ({ figures: { ...g.figures, [moment]: figuresNow() } }))
}

/** Carries out the story from one step to the end, holding between steps when nobody wants it to run by itself. */
async function run(from: number) {
  stopClock()
  const mine = (clock = createClock((spent) => { if (clock === mine) set({ spent }) }))
  const stage = createStage(mine)
  alive = true
  // After a reload the city has to be fetched again before it can be counted.
  void useCity.getState().load()
  for (let at = from; at <= LAST; at++) {
    const { id, seconds } = story[at]!
    const { target } = get()
    const hurried = target !== null && at < target
    if (target !== null && !hurried) set({ target: null })
    mine.restart()
    mine.hurry(hurried)
    set({ status: 'playing', why: null, at, shown: null, missing: null })
    try {
      // Something may be missing because the viewer has already pressed it. Then the step is simply done.
      if (id === 'figures') await count(stage, 'after')
      await script[id](stage).catch((problem: unknown) => { if (!(problem instanceof Lost && isDone(id, factsNow()))) throw problem })
      await stage.until(() => isDone(id, factsNow()), `the result of step ${at + 1}`)
      // Nothing left to press, only something to look at.
      usePointer.setState({ on: false })
      // One report more is open now. The city is counted before anybody starts to repair it.
      if (id === 'assign') await count(stage, 'open')
      set((g) => ({ done: Math.max(g.done, at + 1) }))
      if (get().auto) await mine.rest(Math.max(0, seconds * 1000 - mine.spent))
      // Where the viewer has to press Next, the ring stays on what the step is about.
      if (get().target === null && !get().auto && at < LAST) {
        hold('step')
        await mine.turn()
      }
    } catch (problem) {
      if (problem instanceof Stopped || mine.stopped) return
      alive = false
      usePointer.setState(noPointer)
      set({ status: 'stuck', why: null, target: null, missing: problem instanceof Lost ? problem.message : 'something on this screen' })
      if (!(problem instanceof Lost)) console.error(problem)
      return
    }
  }
  alive = false
  usePointer.setState(noPointer)
  // The last card says it all. Messages from steps that went by quickly would only lie over it.
  useToasts.setState({ items: [] })
  set({ status: 'finished', why: null, target: null })
}

/** The original data, the city's figures as they are then, and Ayesha at the door. */
async function prepare() {
  stopClock()
  useToasts.setState({ items: [] })
  await resetDemo()
  await useCity.getState().load()
  set({ startedAt: Date.now(), figures: { before: figuresNow() } })
  rehearse()
}

export async function start({ auto }: { auto: boolean }) {
  set({ ...freshRun, status: 'starting', auto })
  await prepare()
  void run(0)
}

export async function reset() {
  const { auto } = get()
  set({ ...freshRun, status: 'starting', auto })
  await prepare()
  set({ status: 'held', why: 'ready' })
  await router.navigate('/citizen/feed')
}

export function hold(why: HoldReason) {
  const { status, why: already } = get()
  // Paused on purpose, and then the viewer did something: the step has to look around again before it goes on.
  if (status === 'held' && already === 'asked' && why === 'yours') return set({ why })
  if (status !== 'playing') return
  clock.hold()
  set({ status: 'held', why })
}

export function play() {
  const { status, why, at, done } = get()
  if (status !== 'held' && status !== 'stuck') return
  // In the middle of a step nothing has changed, so it goes on. Otherwise the step looks around again first.
  if (alive && status === 'held' && (why === 'asked' || why === 'hidden' || why === 'step')) {
    set({ status: 'playing', why: null })
    return clock.go()
  }
  void run(done > at ? Math.min(done, LAST) : at)
}

/** Finishes the step that is on, quickly, or starts the next one. */
export function next() {
  const { status, why } = get()
  if (status === 'playing') return clock.hurry(true)
  if (status === 'held' && why !== 'step' && alive) clock.hurry(true)
  play()
}

export function setAuto(auto: boolean) {
  set({ auto })
  if (auto && get().why === 'step') play()
}

/** A finished step is shown again. A later one is carried out, after everything before it. */
export async function choose(index: number) {
  const { status, at, done } = get()
  if (status === 'starting' || status === 'off') return
  if (index < done && index !== at) return look(index)
  if (index === at && get().shown === null) return
  set({ target: index > at ? index : null, shown: null })
  if (status === 'playing' && index > at) return clock.hurry(true)
  void run(Math.min(Math.max(at, done), index))
}

async function look(index: number) {
  stopClock()
  const { status } = get()
  set({ status: status === 'finished' ? 'finished' : 'held', why: 'looking', shown: index, target: null })
  const { part, path } = resultOf(story[index]!.id)
  sitAs(part)
  await router.navigate(path, { flushSync: true })
}

/** From a step on show again to where the story was. */
export async function back() {
  if (get().status !== 'finished') return play()
  set({ shown: null, why: null })
  sitAs('admin')
  await router.navigate('/admin/overview', { flushSync: true })
}

/** Closes the guide. What the story did stays, until the demo is reset. */
export function close() {
  stopClock()
  set(freshRun)
}
