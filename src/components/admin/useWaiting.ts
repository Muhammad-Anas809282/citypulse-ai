import { useMemo } from 'react'
import { openAppeals, openCases, openRequests, type ModerationCase } from '@/domain/platform'
import { useCommunity } from '@/store/community'
import { useDirectory } from '@/store/directory'
import { usePlatform } from '@/store/platform'
import { caseTitle } from './words'

export interface WaitingItem {
  kind: 'case' | 'appeal' | 'request'
  id: string
  title: string
  body: string
  at: number
  /** A report that no department has seen yet. */
  urgent?: boolean
}

/** The administration's to-do list, worked out from the records themselves. */
export function useWaiting() {
  const { reports, comments } = useCommunity()
  const { flags, appeals, requests } = usePlatform()
  const departments = useDirectory((s) => s.departments)
  return useMemo(() => {
    const cases = openCases(reports, comments, flags)
    const [second, staff] = [openAppeals(appeals), openRequests(requests)]
    const items: WaitingItem[] = [
      ...cases.map((c: ModerationCase): WaitingItem => ({ kind: 'case', id: c.id, title: caseTitle[c.kind], body: c.comment ? `“${c.comment.body}”` : c.report.title, at: c.at, urgent: c.kind === 'held' })),
      ...second.map((a): WaitingItem => ({ kind: 'appeal', id: a.id, title: 'An appeal', body: reports.find((r) => r.id === a.reportId)?.title ?? a.reportId, at: a.at })),
      ...staff.map((r): WaitingItem => ({ kind: 'request', id: r.id, title: 'Someone asks for access', body: `${r.name}, ${departments.find((d) => d.id === r.departmentId)?.shortName ?? ''}`, at: r.at })),
    ].sort((a, b) => Number(Boolean(b.urgent)) - Number(Boolean(a.urgent)) || a.at - b.at)
    return { cases, appeals: second, requests: staff, items }
  }, [reports, comments, flags, appeals, requests, departments])
}
