import { useEffect, useRef, useState } from 'react'
import { insightService, type InsightInput } from '@/data/ai/insights'
import { isOpen } from '@/domain/community'
import type { Insight } from '@/domain/insight'

type Reading = { status: 'reading' | 'ready' | 'error'; items: Insight[] }
export type Insights = Reading & { retry: () => void }

/** What the AI notices across the city. Reads again when a report opens, closes or moves on. */
export function useInsights(input: InsightInput): Insights {
  const [state, setState] = useState<Reading>({ status: 'reading', items: [] })
  const [attempt, setAttempt] = useState(0)
  const current = useRef(input)
  useEffect(() => {
    current.current = input
  })
  const openReports = input.reports.filter(isOpen).map((r) => r.id).join()

  useEffect(() => {
    let active = true
    setState((s) => ({ ...s, status: 'reading' }))
    insightService.read(current.current).then(
      (items) => active && setState({ status: 'ready', items }),
      () => active && setState((s) => ({ ...s, status: 'error' })),
    )
    return () => {
      active = false
    }
  }, [openReports, attempt])
  return { ...state, retry: () => setAttempt((n) => n + 1) }
}
