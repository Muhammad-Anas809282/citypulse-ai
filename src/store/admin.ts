import { cityData } from '@/data/source'
import { can, type Capability } from '@/domain/access'
import { addEntry, type AuditEntry } from '@/domain/audit'
import type { Zone } from '@/domain/city'
import type { AdminAction } from '@/domain/messages'
import type { Officer, Official } from '@/domain/operations'
import { departmentIdFor, rulesProblem, type Appeal, type ModerationCase, type PlatformRules, type PlatformSettings, type StaffRequest } from '@/domain/platform'
import type { CategoryId, Citizen, Department, DepartmentId, Flag, Severity } from '@/domain/types'
import { isLive } from '@/lib/mode'
import { zoneChanges } from '@/domain/zones'
import { useCity } from './city'
import { useCommunity } from './community'
import { adminNow, useDirectory } from './directory'
import { noteLoss, reasonOf } from './keep'
import { useOperations } from './operations'
import { usePlatform } from './platform'
import { useSession } from './session'
import { toast } from './toast'

/**
 * Everything an administrator can do. Each action checks who is asking, changes the screens at once,
 * writes the audit log, and is undone if the server refuses.
 */

type Entry = Omit<AuditEntry, 'id' | 'at' | 'actor' | 'seal'>
const put = usePlatform.setState
const write = (actor: string, entry: Entry): AuditEntry['id'] => {
  const id = crypto.randomUUID()
  // A server writes its own log, where nobody can change it. This browser reads that one again instead.
  if (isLive) return id
  put((s) => ({ audit: addEntry(s.audit, { id, at: Date.now(), actor, ...entry }) }))
  return id
}

/** What a server needs to know beyond the action itself, because it repeats the decision and trusts no result from here. */
type More = { note?: string; labels?: Relabel; moves?: Record<string, string> }

/** How the newest decision ended. */
let newest: Promise<boolean> = Promise.resolve(true)
/** For good news on a screen. The demo's changes take effect at once. A server's may be refused, or wait for somebody to agree, and then there is no good news. */
export function afterSaving(then: () => void): void {
  if (!isLive) return then()
  void newest.then((saved) => { if (saved) then() })
}

/** After a decision in a live build: shows the server's log, and whatever else it changed. */
const readAgain = () => void usePlatform.getState().reload()

/** `change` does the work and returns how to undo it, or null when it could not be done. */
function act(needs: Capability, action: AdminAction, entry: Entry, change: (admin: string) => (() => void) | null, more?: More): boolean {
  const admin = adminNow()
  if (!admin || !can('admin', needs)) return false
  const undo = change(admin.name)
  if (!undo) return false
  write(admin.name, entry)
  if (isLive) {
    newest = cityData.decide({ ...action, note: entry.note, ...more } as AdminAction).then(() => { readAgain(); return true }, (error: unknown) => {
      undo()
      noteLoss(error)
      // Some changes need a second administrator. Until then nothing has changed, which is no mistake.
      if ((error as { code?: string } | null)?.code === 'waits_for_agreement') {
        toast.info('Another administrator has to agree', reasonOf(error, 'It takes effect after that.'))
        readAgain()
      } else toast.error('That did not save', reasonOf(error, 'Check your connection and try again.'))
      return false
    })
    return true
  }
  cityData.decide(action).catch(() => {
    undo()
    // The log keeps what happened, including that it did not go through.
    write('CityPulse', { ...entry, action: `Took back: ${entry.action.replace(/^./, (c) => c.toLowerCase())}`, note: 'The server did not accept it.' })
    toast.error('That did not save', 'Check your connection and try again.')
  })
  return true
}

/* ---------- Moderation ---------- */

/** Closes every flag on one thing with the same answer. Makes one if a held report never had any. */
function settle({ kind, report, comment }: ModerationCase, kept: boolean, by: string, note?: string): () => void {
  const before = usePlatform.getState().flags
  const target = { kind: kind === 'comment' ? ('comment' as const) : ('report' as const), id: comment?.id ?? report.id }
  const decision = { kept, by, at: Date.now(), note: note?.trim() || undefined }
  const mine = (f: Flag) => f.kind === target.kind && f.targetId === target.id && !f.decision
  const flags = before.map((f) => (mine(f) ? { ...f, decision } : f))
  put({ flags: before.some(mine) ? flags : [...flags, { id: `held-${report.id}-${decision.at}`, kind: 'report', targetId: report.id, by: 'ai', reason: report.triage?.category ? 'unsure' : 'unclear', confidence: report.triage?.confidence, at: report.createdAt, decision }] })
  return () => put({ flags: before })
}
const both = (...undo: (() => void)[]) => () => undo.forEach((u) => u())
const aboutReport = (r: { id: string; title: string }) => ({ kind: 'report' as const, id: r.id, label: r.title })

export interface Relabel {
  category: CategoryId
  severity: Severity
  departmentId: DepartmentId
}

/** Lets a held report go on to its department, with the moderator's corrections. */
export function passReport(item: ModerationCase, labels: Relabel, note: string): boolean {
  const { report } = item
  const { categories, departments } = useDirectory.getState()
  const named = { category: (id: string) => categories.find((c) => c.id === id)?.label ?? id, departmentId: (id: string) => departments.find((d) => d.id === id)?.shortName ?? id, severity: (id: string) => id }
  const changes = (['category', 'severity', 'departmentId'] as const).filter((k) => labels[k] !== report[k]).map((k) => ({ label: { category: 'Problem', severity: 'Severity', departmentId: 'Department' }[k], before: named[k](report[k]), after: named[k](labels[k]) }))
  return act('moderation.review', { type: 'report', reportId: report.id, authorId: report.authorId, title: report.title, outcome: 'passed', note }, { area: 'moderation', action: changes.length ? 'Corrected a report and let it through' : 'Let a report through', target: aboutReport(report), note: note.trim() || undefined, changes: changes.length ? changes : undefined }, (admin) => {
    const undo = useCommunity.getState().judgeReport(report.id, { status: 'under_review', note: note.trim() || 'A moderator read this and passed it on.', category: labels.category, severity: labels.severity, passedTo: labels.departmentId })
    return undo && both(undo, settle(item, true, admin, note))
  }, { labels })
}

/** Turns a report down. Its author is told why, and may appeal. */
export const refuseReport = (item: ModerationCase, note: string): boolean =>
  act('moderation.review', { type: 'report', reportId: item.report.id, authorId: item.report.authorId, title: item.report.title, outcome: 'refused', note }, { area: 'moderation', action: 'Turned a report down', target: aboutReport(item.report), note: note.trim() }, (admin) => {
    const undo = useCommunity.getState().judgeReport(item.report.id, { status: 'rejected', note })
    return undo && both(undo, settle(item, false, admin, note))
  })

/** A neighbour complained about a published report, and it stays. */
export const keepReport = (item: ModerationCase): boolean =>
  act('moderation.review', { type: 'report', reportId: item.report.id, authorId: item.report.authorId, title: item.report.title, outcome: 'kept' }, { area: 'moderation', action: 'Kept a report', target: aboutReport(item.report) }, (admin) => settle(item, true, admin))

export function judgeComment(item: ModerationCase, kept: boolean, note = ''): boolean {
  const { comment, report } = item
  if (!comment) return false
  return act('moderation.review', { type: 'comment', commentId: comment.id, authorId: comment.authorId, reportId: report.id, title: report.title, kept, note }, { area: 'moderation', action: kept ? 'Kept a comment' : 'Removed a comment', target: aboutReport(report), note: note.trim() || undefined }, (admin) => {
    const undo = kept ? () => undefined : useCommunity.getState().setCommentRemoved(comment.id, true)
    return undo && both(undo, settle(item, kept, admin, note))
  })
}

/* ---------- Appeals ---------- */

/** The second look. Reopening sends the report back to a department, which may be another one. */
export function answerAppeal(appeal: Appeal, reopened: boolean, note: string, departmentId?: DepartmentId): boolean {
  const report = useCommunity.getState().reports.find((r) => r.id === appeal.reportId)
  if (!report || appeal.decision) return false
  const answered = (by: string): Appeal => ({ ...appeal, decision: { reopened, by, at: Date.now(), note: note.trim() } })
  return act('moderation.review', { type: 'appeal', appeal: answered(adminNow()?.name ?? ''), title: report.title }, { area: 'moderation', action: reopened ? 'Reopened a report after an appeal' : 'Kept a decision after an appeal', target: aboutReport(report), note: note.trim() }, (admin) => {
    const undo = reopened ? useCommunity.getState().judgeReport(report.id, { status: 'under_review', note, passedTo: departmentId }) : () => undefined
    if (!undo) return null
    const before = usePlatform.getState().appeals
    put({ appeals: before.map((a) => (a.id === appeal.id ? answered(admin) : a)) })
    return both(undo, () => put({ appeals: before }))
  }, { labels: { category: report.category, severity: report.severity, departmentId: departmentId ?? report.departmentId } })
}

/* ---------- Staff ---------- */

export function answerRequest(request: StaffRequest, approved: boolean, note = '', zoneId = ''): boolean {
  if (request.decision) return false
  const official: Official | undefined = approved ? { id: `official-${request.staffNo.toLowerCase()}`, staffNo: request.staffNo, name: request.name, title: request.title, departmentId: request.departmentId, zoneId } : undefined
  // Two people can never share a number, whatever the administrator pressed.
  if (official && useDirectory.getState().staff.some((o) => o.staffNo === official.staffNo)) return false
  return act('people.manage', { type: 'staff', request, official }, { area: 'people', action: approved ? 'Gave staff access' : 'Refused staff access', target: { kind: 'staff', id: request.staffNo, label: request.name }, note: note.trim() || undefined }, (by) => {
    const { requests, staff } = usePlatform.getState()
    put({ requests: requests.map((r) => (r.id === request.id ? { ...r, decision: { approved, by, at: Date.now(), note: note.trim() || undefined } } : r)), staff: official ? [...staff, official] : staff })
    return () => put({ requests, staff })
  })
}

export const setAccess = (official: Official, allowed: boolean, note = ''): boolean =>
  act('people.manage', { type: 'access', officialId: official.id, allowed }, { area: 'people', action: allowed ? 'Gave access back' : 'Took access away', target: { kind: 'staff', id: official.staffNo, label: official.name }, note: note.trim() || undefined }, () => {
    const { revoked } = usePlatform.getState()
    put({ revoked: allowed ? revoked.filter((id) => id !== official.id) : [...revoked, official.id] })
    return () => put({ revoked })
  })

/* ---------- Citizens ---------- */

const aboutCitizen = (c: Pick<Citizen, 'id' | 'name'>) => ({ kind: 'citizen' as const, id: c.id, label: c.name })

/** `days` is null for a pause without an end. */
export function pauseCitizen(citizen: Citizen, days: number | null, reason: string): boolean {
  const at = Date.now()
  const until = days === null ? null : at + days * 86_400_000
  return act('people.manage', { type: 'suspension', citizenId: citizen.id, until, reason }, { area: 'people', action: days === null ? 'Paused an account' : `Paused an account for ${days} ${days === 1 ? 'day' : 'days'}`, target: aboutCitizen(citizen), note: reason.trim() }, () =>
    useCommunity.getState().setSuspension(citizen.id, { until, reason: reason.trim(), at }))
}
export const restoreCitizen = (citizen: Citizen): boolean =>
  act('people.manage', { type: 'restore', citizenId: citizen.id }, { area: 'people', action: 'Gave an account back', target: aboutCitizen(citizen) }, () => useCommunity.getState().setSuspension(citizen.id, undefined))
export const messageCitizen = (citizen: Citizen, body: string): boolean =>
  act('people.manage', { type: 'warning', citizenId: citizen.id, body: body.trim() }, { area: 'people', action: 'Sent a message to a citizen', target: aboutCitizen(citizen), note: body.trim() }, () => () => undefined)

/** Looking at someone who hides their name leaves a mark, so it is never done idly. Null when it could not be written down, and then nobody may look. */
export async function notePrivateView(citizen: Citizen): Promise<string | null> {
  const admin = adminNow()
  if (!admin) return null
  let name: string
  try {
    name = (await cityData.notePrivateView(citizen.id)) ?? citizen.name
  } catch (error) {
    toast.error('The name stays hidden', reasonOf(error, 'We could not write this in the audit log. Check your connection and try again.'))
    return null
  }
  if (isLive) readAgain()
  write(admin.name, { area: 'people', action: 'Opened a private profile', target: aboutCitizen(citizen) })
  return name
}

/* ---------- Departments ---------- */

export function saveDepartment(draft: Omit<Department, 'id'> & { id?: string }, takes: CategoryId[]): boolean {
  const { departments, categories } = useDirectory.getState()
  const before = departments.find((d) => d.id === draft.id)
  const id = draft.id ?? departmentIdFor(draft.shortName)
  if (!before && departments.some((d) => d.id === id)) return false
  const department: Department = { id, name: draft.name.trim(), shortName: draft.shortName.trim(), remit: draft.remit.trim() }
  const moved = categories.filter((c) => takes.includes(c.id) && c.departmentId !== id)
  const changes = [
    ...(before ? ([['Name', 'name'], ['Short name', 'shortName'], ['Looks after', 'remit']] as const).filter(([, k]) => before[k] !== department[k]).map(([label, k]) => ({ label, before: before[k], after: department[k] })) : []),
    ...moved.map((c) => ({ label: c.label, before: departments.find((d) => d.id === c.departmentId)?.shortName ?? '', after: department.shortName })),
  ]
  if (before && !changes.length) return true
  return act('people.manage', { type: 'department', department, owns: moved.map((c) => c.id) }, { area: 'departments', action: before ? 'Changed a department' : 'Added a department', target: { kind: 'department', id, label: department.shortName }, changes: changes.length ? changes : undefined }, () => {
    const saved = usePlatform.getState()
    const { departments: list, owners, zones } = saved
    put({
      departments: [...list.filter((d) => d.id !== id), department],
      owners: { ...owners, ...Object.fromEntries(moved.map((c) => [c.id, id])) },
      // A new department starts with one office for the whole city. The boundaries can be drawn later.
      ...(!before && { zones: [...useCity.getState().zones, { id: `${id}-city`, departmentId: id, name: `${department.shortName} Karachi`, districts: useCity.getState().districts.map((d) => d.id) }] }),
    })
    return () => put({ departments: list, owners, zones })
  })
}

export const addOfficer = (officer: Officer): boolean =>
  act('people.manage', { type: 'officer', officer }, { area: 'departments', action: 'Added a field officer', target: { kind: 'department', id: officer.departmentId, label: officer.name }, note: officer.post }, () => {
    const { officers } = useOperations.getState()
    useOperations.setState({ officers: [...officers, officer] })
    return () => useOperations.setState({ officers })
  })

/* ---------- Rules, zones and settings ---------- */

export function saveRules(rules: PlatformRules, changes: AuditEntry['changes'], note: string): boolean {
  if (rulesProblem(rules)) return false
  return act('platform.configure', { type: 'rules', rules }, { area: 'platform', action: 'Changed the priority rules', target: { kind: 'rules', id: 'rules', label: 'Priority rules' }, changes, note: note.trim() || undefined }, () => {
    const before = usePlatform.getState().rules
    put({ rules })
    return () => put({ rules: before })
  })
}

/** `moves` sends the officers of a closed office to the one that took its districts. */
export function saveZones(zones: Zone[], departmentId: DepartmentId, moves: Record<string, string>): boolean {
  const { zones: now, districts } = useCity.getState()
  const label = useDirectory.getState().departments.find((d) => d.id === departmentId)?.shortName ?? departmentId
  return act('platform.configure', { type: 'zones', zones }, { area: 'platform', action: 'Redrew the boundaries', target: { kind: 'zones', id: departmentId, label }, changes: zoneChanges(now, zones, districts) }, () => {
    const [before, { officers }] = [usePlatform.getState().zones, useOperations.getState()]
    put({ zones })
    if (Object.keys(moves).length) useOperations.setState({ officers: officers.map((o) => (moves[o.zoneId] ? { ...o, zoneId: moves[o.zoneId]! } : o)) })
    return () => {
      put({ zones: before })
      useOperations.setState({ officers })
    }
  }, { moves })
}

export function saveSettings(next: Partial<PlatformSettings>, change: { label: string; before: string; after: string }): boolean {
  const before = usePlatform.getState().settings
  const settings = { ...before, ...next }
  return act('platform.configure', { type: 'settings', settings }, { area: 'platform', action: 'Changed a setting', target: { kind: 'settings', id: 'settings', label: 'Settings' }, changes: [change] }, () => {
    put({ settings })
    return () => put({ settings: before })
  })
}

/* ---------- From everyone else ---------- */

/** Signing in and out belongs in the log too. Returns a function that stops watching. */
export function watchSignIns(): () => void {
  return useSession.subscribe((now, before) => {
    for (const [key, list] of [['adminId', useDirectory.getState().admins], ['officialId', useDirectory.getState().staff]] as const) {
      if (now[key] === before[key]) continue
      const [left, came] = [list.find((p) => p.id === before[key]), list.find((p) => p.id === now[key])]
      if (left) write(left.name, { area: 'people', action: 'Signed out', target: { kind: 'staff', id: left.staffNo, label: left.name } })
      if (came) write(came.name, { area: 'people', action: 'Signed in', target: { kind: 'staff', id: came.staffNo, label: came.name } })
    }
  })
}

const fail = (undo: () => void) => (error: unknown) => {
  undo()
  noteLoss(error)
  toast.error('That did not go through', reasonOf(error, 'Check your connection and try again.'))
}

/** A citizen asks a moderator to look at something. Asking twice changes nothing. */
export function sendFlag(flag: Pick<Flag, 'kind' | 'targetId' | 'by' | 'reason' | 'note'>) {
  const { flags } = usePlatform.getState()
  if (flags.some((f) => f.by === flag.by && f.targetId === flag.targetId && !f.decision)) return
  const made: Flag = { ...flag, id: crypto.randomUUID(), at: Date.now() }
  put({ flags: [...flags, made] })
  cityData.sendFlag(made).catch(fail(() => put((s) => ({ flags: s.flags.filter((f) => f.id !== made.id) }))))
}

export function sendAppeal(appeal: Pick<Appeal, 'reportId' | 'citizenId' | 'body'>) {
  const made: Appeal = { ...appeal, body: appeal.body.trim(), id: crypto.randomUUID(), at: Date.now() }
  put((s) => ({ appeals: [...s.appeals, made] }))
  cityData.sendAppeal(made).catch(fail(() => put((s) => ({ appeals: s.appeals.filter((a) => a.id !== made.id) }))))
}

export async function askForAccess(request: Omit<StaffRequest, 'id' | 'at' | 'decision'>): Promise<void> {
  const made: StaffRequest = { ...request, id: crypto.randomUUID(), at: Date.now() }
  await cityData.askForAccess(made)
  // A second request with the same number replaces the first.
  put((s) => ({ requests: [...s.requests.filter((r) => r.decision || r.staffNo !== made.staffNo), made] }))
}
