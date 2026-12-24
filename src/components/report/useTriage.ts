import { useEffect, useRef, useState } from 'react'
import { triageService, type TriageStage } from '@/data/ai/triage'
import { draftKey, type Triage } from '@/domain/reporting'
import { publicReports, useCommunity } from '@/store/community'
import { useDirectory } from '@/store/directory'
import { useDraft } from '@/store/draft'
import { useSession, viewerIdOf } from '@/store/session'

/** Runs the check when the draft has changed since the last one. Leaving the screen stops it. */
export function useTriage() {
  const checkedKey = useDraft((s) => s.checkedKey)
  const saved = useDraft((s) => s.triage)
  const key = useDraft(draftKey)
  const [reading, setReading] = useState<{ done: TriageStage[]; triage: Triage | null }>({ done: [], triage: null })
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const current = checkedKey === key
  // Only a check that ran in front of the person earns the entrance animation.
  const watched = useRef(!current)

  useEffect(() => {
    if (useDraft.getState().checkedKey === key) return
    const controller = new AbortController()
    watched.current = true
    setFailed(false)
    setReading({ done: [], triage: null })
    const { media, body, position, area, place } = useDraft.getState()
    const { categories } = useDirectory.getState()
    triageService
      .analyse(
        { draft: { media, body, position, area, place }, categories, reports: publicReports(useCommunity.getState().reports, viewerIdOf(useSession.getState())) },
        { signal: controller.signal, onStage: (stage, triage) => setReading((r) => ({ done: [...r.done, stage], triage })) },
      )
      .then((triage) => useDraft.getState().finishCheck(triage, key, categories))
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [key, attempt])

  return {
    /** The finished answer, or null while the check is running. */
    triage: current ? saved : null,
    reading,
    failed,
    watched: watched.current,
    retry: () => setAttempt((n) => n + 1),
  }
}
