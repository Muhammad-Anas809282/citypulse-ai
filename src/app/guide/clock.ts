/** Thrown inside a step when the guide is closed, reset or sent elsewhere. */
export class Stopped extends Error {}

/** All waiting in the guided demo goes through one clock, so everything can be held, hurried or stopped together. */
export function createClock(onSpent: (seconds: number) => void = () => undefined) {
  let held = false
  let stopped = false
  let hurried = false
  let spent = 0
  const sleepers = new Set<() => void>()
  const wake = () => [...sleepers].forEach((up) => up())
  /** Sleeps, or until something changes. */
  const nap = (ms: number) =>
    new Promise<void>((resolve) => {
      const up = () => {
        clearTimeout(timer)
        sleepers.delete(up)
        resolve()
      }
      const timer = setTimeout(up, ms)
      sleepers.add(up)
    })
  /** Returns when the story may go on. */
  const turn = async () => {
    while (held && !stopped) await nap(60_000)
    if (stopped) throw new Stopped()
  }
  /** A short wait that counts as playing. Hurrying does not skip it, because something real is being waited for. */
  const beat = async (ms = 80) => {
    await turn()
    const from = Date.now()
    await nap(ms)
    spent += Date.now() - from
    onSpent(spent / 1000)
    await turn()
  }
  return {
    turn,
    beat,
    /** Time for the viewer. Hurrying skips it, and holding does not use it up. */
    rest: async (ms: number) => {
      const until = spent + ms
      await turn()
      while (!hurried && spent < until) await beat(Math.min(200, until - spent))
    },
    hold: () => { held = true; wake() },
    go: () => { held = false; wake() },
    stop: () => { stopped = true; wake() },
    hurry: (on: boolean) => { hurried = on; wake() },
    /** Starts counting again, for the next step. */
    restart: () => { spent = 0; onSpent(0) },
    get hurried() { return hurried },
    get held() { return held },
    get stopped() { return stopped },
    get spent() { return spent },
  }
}
export type Clock = ReturnType<typeof createClock>
