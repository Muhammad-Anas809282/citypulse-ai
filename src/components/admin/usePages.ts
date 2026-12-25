import { useCallback, useEffect, useRef, useState } from 'react'
import { isLive } from '@/lib/mode'
import { usePlatform } from '@/store/platform'

/** The most rows one request may bring. */
const MOST = 100
const START = 50

interface Loaded<P, T, C> {
  key: string
  rows: T[]
  next: C | null
  /** The newest answer, for what it says beside its rows. */
  page: P
}

/**
 * A list that is too long to load at once, page by page from the server. Null in the demo, whose browser has everything.
 * `key` names the question: with another key the list starts again. After a decision it is read again in place.
 */
export function usePages<P, T, C>(key: string, ask: (cursor: C | null, limit: number) => Promise<P | null>, read: (page: P) => { rows: T[]; next: C | null }) {
  const [loaded, setLoaded] = useState<Loaded<P, T, C> | null>(null)
  const [state, setState] = useState<'busy' | 'ready' | 'error'>('busy')
  const [again, setAgain] = useState(0)
  // Every decision reads the platform again, which makes this list a new one.
  const news = usePlatform((s) => s.flags)
  const now = useRef({ ask, read, loaded, turn: 0 })
  now.current.ask = ask
  now.current.read = read
  now.current.loaded = loaded

  const fetchPage = useCallback(async (from: Loaded<P, T, C> | null, limit: number) => {
    const turn = ++now.current.turn
    setState('busy')
    try {
      const page = await now.current.ask(from?.next ?? null, limit)
      if (turn !== now.current.turn || !page) return
      const { rows, next } = now.current.read(page)
      setLoaded({ key, rows: [...(from?.rows ?? []), ...rows], next, page })
      setState('ready')
    } catch {
      if (turn === now.current.turn) setState('error')
    }
  }, [key])

  useEffect(() => {
    if (!isLive) return
    const before = now.current.loaded
    const same = before?.key === key
    // Typing asks once it pauses.
    const timer = setTimeout(() => void fetchPage(null, same ? Math.min(MOST, Math.max(START, before.rows.length)) : START), same || !before ? 0 : 250)
    return () => clearTimeout(timer)
  }, [key, news, again, fetchPage])

  if (!isLive) return null
  return {
    /** Null until the first answer. While another question is asked, the old answer stays. */
    rows: loaded?.rows ?? null,
    page: loaded?.page ?? null,
    next: loaded?.next ?? null,
    state,
    more: () => { if (loaded && loaded.key === key && loaded.next !== null && state !== 'busy') void fetchPage(loaded, START) },
    retry: () => setAgain((n) => n + 1),
  }
}
