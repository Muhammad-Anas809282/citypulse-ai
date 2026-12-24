import { useEffect, useMemo, useState } from 'react'

export interface Reading<T> {
  /** `value` is the newest answer there is. While the next one is on its way, or failed to come, it is the one before. */
  status: 'reading' | 'ready' | 'error'
  value: T | undefined
  retry: () => void
}

/** How one question ended. */
export interface Settled<T> {
  of: unknown
  ok: boolean
  value: T | undefined
}

const pending = <T>(answer: T | Promise<T>): answer is Promise<T> => answer instanceof Promise

/** What to show, given the question just asked and how the last finished one ended. */
export function readingOf<T>(answer: T | Promise<T>, last: Settled<T> | null): Omit<Reading<T>, 'retry'> {
  if (!pending(answer)) return { status: 'ready', value: answer }
  // An answer to an older question never counts as the answer to this one.
  if (last?.of !== answer) return { status: 'reading', value: last?.value }
  return { status: last.ok ? 'ready' : 'error', value: last.value }
}

/**
 * Asks again whenever something in `on` changes. An answer that is there at once is shown in the same frame,
 * so the simulated AI never makes a screen blink. One that takes time is waited for.
 */
export function useReading<T>(ask: () => T | Promise<T>, on: readonly unknown[]): Reading<T> {
  const [attempt, setAttempt] = useState(0)
  const [last, setLast] = useState<Settled<T> | null>(null)
  const answer = useMemo(ask, [...on, attempt])
  useEffect(() => {
    if (!pending(answer)) return
    let active = true
    answer.then(
      (value) => active && setLast({ of: answer, ok: true, value }),
      () => active && setLast((s) => ({ of: answer, ok: false, value: s?.value })),
    )
    return () => {
      active = false
    }
  }, [answer])
  return { ...readingOf(answer, last), retry: () => setAttempt((n) => n + 1) }
}
