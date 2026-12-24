import type { Zone } from './city'
import type { Officer, Official } from './operations'
import type { Appeal, PlatformRules, PlatformSettings, StaffRequest } from './platform'
import type { CategoryId, Department, DepartmentId, Report, ReportStatus, StatusEvent } from './types'

/** What people are told when something happens to their report or their account. Whoever sends it, the words are the same. */

export interface Message {
  title: string
  body: string
}

type NameOf = (departmentId: DepartmentId) => string
type About = Pick<Report, 'title' | 'departmentId'>

/* ---------- From departments ---------- */

/** What the author hears, then what a follower hears. */
const headline: Partial<Record<ReportStatus, (department: string) => [string, string]>> = {
  assigned: (d) => [`${d} accepted your report`, `${d} accepted a report you follow`],
  in_progress: (d) => [`${d} has started work on your report`, 'A report you follow is in progress'],
  resolved: (d) => [`${d} says your report is fixed`, `${d} says a report you follow is fixed`],
  rejected: (d) => [`${d} did not accept your report`, 'A report you follow was not accepted'],
}

/** What a step a department has taken means to the author and to followers. `report` is as it was before the step. Null when nobody needs to hear. */
export function stepMessages(report: About & Pick<Report, 'history'>, { status, note, passedTo }: Pick<StatusEvent, 'status' | 'note' | 'passedTo'>, nameOf: NameOf): { author: Message; follower: Message } | null {
  const own = nameOf(report.departmentId)
  // Work that a citizen sent back is not accepted twice. It starts again.
  const again = status === 'assigned' && report.history.at(-1)?.by === 'citizen'
  const titles = again
    ? [`${own} is sending a crew back`, `${own} is trying again on a report you follow`]
    : passedTo
      ? [`Your report is now with ${nameOf(passedTo)}`, `${nameOf(passedTo)} now has a report you follow`]
      : headline[status]?.(own)
  if (!titles) return null
  const words = `${report.title}. ${note ?? ''}`.trim()
  return { author: { title: titles[0]!, body: status === 'resolved' ? `${report.title}. Do you agree?` : words }, follower: { title: titles[1]!, body: words } }
}

export const updateMessage = (report: About, body: string, nameOf: NameOf): Message => ({ title: `${nameOf(report.departmentId)} posted an update`, body: `${report.title}. ${body}` })
export const reminderMessage = (report: About, nameOf: NameOf): Message => ({ title: `${nameOf(report.departmentId)} is waiting for your answer`, body: `${report.title}. Is it fixed?` })

/* ---------- From administrators ---------- */

/** What an administrator can ask the server to do. One door, so every change is written to the log. */
export type AdminAction =
  | { type: 'report'; reportId: string; authorId: string; title: string; outcome: 'passed' | 'refused' | 'kept'; note?: string }
  | { type: 'comment'; commentId: string; authorId: string; reportId: string; title: string; kept: boolean; note?: string }
  | { type: 'appeal'; appeal: Appeal; title: string }
  | { type: 'staff'; request: StaffRequest; official?: Official }
  | { type: 'access'; officialId: string; allowed: boolean }
  | { type: 'suspension'; citizenId: string; until: number | null; reason: string }
  | { type: 'restore'; citizenId: string }
  | { type: 'warning'; citizenId: string; body: string }
  | { type: 'department'; department: Department; owns: CategoryId[] }
  | { type: 'officer'; officer: Officer }
  | { type: 'rules'; rules: PlatformRules }
  | { type: 'zones'; zones: Zone[] }
  | { type: 'settings'; settings: PlatformSettings }

const day = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })

/** What the server tells the person an administrator's decision is about. */
export function messageFor(action: AdminAction): { recipientId: string; title: string; body: string; reportId?: string } | null {
  switch (action.type) {
    case 'report': return action.outcome === 'kept' ? null : {
      recipientId: action.authorId, reportId: action.reportId,
      title: action.outcome === 'passed' ? 'A moderator passed your report on' : 'A moderator did not accept your report', body: `${action.title}. ${action.note ?? ''}`.trim(),
    }
    case 'comment': return action.kept ? null : { recipientId: action.authorId, reportId: action.reportId, title: 'A moderator removed your comment', body: `On “${action.title}”. ${action.note ?? ''}`.trim() }
    case 'appeal': return { recipientId: action.appeal.citizenId, reportId: action.appeal.reportId, title: action.appeal.decision?.reopened ? 'Your report is open again' : 'We looked again, and the decision stands', body: `${action.title}. ${action.appeal.decision?.note ?? ''}`.trim() }
    case 'suspension': return { recipientId: action.citizenId, title: action.until ? `Your account is paused until ${day(action.until)}` : 'Your account is paused', body: `${action.reason} You can still read everything.` }
    case 'restore': return { recipientId: action.citizenId, title: 'Your account is active again', body: 'Welcome back. You can report, comment and confirm as before.' }
    case 'warning': return { recipientId: action.citizenId, title: 'A message from the moderators', body: action.body }
    default: return null
  }
}
