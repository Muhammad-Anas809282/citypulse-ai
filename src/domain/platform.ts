import { modeRules, travelModes, type TravelMode } from './commute'
import type { Official } from './operations'
import { priorityOf, priorityPoints, type FactorId, type RiskReading } from './priority'
import { severityOrder, targetHours, targetState } from './report'
import { isHeld, isOpen, privateDetailIn } from './community'
import type { Citizen, Comment, Department, DepartmentId, Flag, Report, Severity } from './types'

/** What administrators run: the rules, the settings, and decisions about people and their words. */

export interface Admin {
  id: string
  staffNo: string
  name: string
  title: string
}

/* ---------- Rules ---------- */

export interface PlatformRules {
  /** The most each reason can add to a priority score. */
  points: Record<FactorId, number>
  /** Hours to fix each level. */
  targets: Record<Severity, number>
  /** Water that stops each way of travelling, in centimetres. */
  wade: Record<TravelMode, number>
}

const readWade = () => Object.fromEntries(travelModes.map((m) => [m, modeRules[m].wadeCm])) as Record<TravelMode, number>
export const defaultRules: PlatformRules = { points: { ...priorityPoints }, targets: { ...targetHours }, wade: readWade() }

/**
 * Puts saved rules in force. The scores, targets and route planner all read these tables, so this is the
 * one place they change. A server would send the rules with the page.
 */
export function applyRules({ points, targets, wade }: PlatformRules) {
  Object.assign(priorityPoints, points)
  Object.assign(targetHours, targets)
  for (const mode of travelModes) modeRules[mode].wadeCm = wade[mode]
}

export const pointsTotal = (points: PlatformRules['points']) => Object.values(points).reduce((a, b) => a + b, 0)
export const WADE_RANGE = [5, 60] as const

/** Why these rules cannot be saved, or null. */
export function rulesProblem({ points, targets, wade }: PlatformRules): string | null {
  const total = pointsTotal(points)
  if (total !== 100) return `The points add up to ${total}. They have to make 100.`
  if (Object.values(points).some((p) => p < 0)) return 'Points cannot be below zero.'
  const hours = [...severityOrder].reverse().map((s) => targets[s])
  if (hours.some((h) => h < 1)) return 'Every target needs at least one hour.'
  if (hours.some((h, i) => i > 0 && h < hours[i - 1]!)) return 'A more serious problem cannot have more time than a lesser one.'
  if (Object.values(wade).some((cm) => cm < WADE_RANGE[0] || cm > WADE_RANGE[1])) return `Water limits go from ${WADE_RANGE[0]} to ${WADE_RANGE[1]} cm.`
  return null
}

export interface RulePreviewRow {
  report: Report
  before: number
  after: number
  /** Places gained in the ranking. Negative when it falls. */
  moved: number
}
export interface RulePreview {
  rows: RulePreviewRow[]
  lateBefore: number
  lateAfter: number
}

/** What new rules would do to the open reports of the whole city, before anyone saves them. */
export function previewRules(reports: Report[], riskOf: (r: Report) => RiskReading, before: PlatformRules, after: PlatformRules, now: number): RulePreview {
  const open = reports.filter((r) => isOpen(r) && !isHeld(r))
  const rank = (rules: PlatformRules) => open.map((report) => ({ report, score: priorityOf(report, riskOf(report), now, rules).score })).sort((a, b) => b.score - a.score || a.report.createdAt - b.report.createdAt)
  const [was, is] = [rank(before), rank(after)]
  const place = new Map(was.map((r, i) => [r.report.id, i]))
  const late = (rules: PlatformRules) => open.filter((r) => targetState(r, now, rules.targets).kind === 'late').length
  return {
    rows: is.map(({ report, score }, i) => ({ report, after: score, before: was[place.get(report.id)!]!.score, moved: place.get(report.id)! - i })),
    lateBefore: late(before),
    lateAfter: late(after),
  }
}

/* ---------- Settings ---------- */

export interface Announcement {
  title: string
  body: string
  tone: 'info' | 'warning'
}

export interface PlatformSettings {
  /** Shown to everyone at the top of every screen. */
  announcement: Announcement | null
  /** New citizens may join. */
  signUps: boolean
  /** Citizens may send new reports. */
  newReports: boolean
  alerts: { status: boolean; area: boolean; commute: boolean }
  /** Below this confidence, a person checks a report before its department sees it. 0 to 1. */
  sure: number
  /** The AI reads new comments for insults, adverts and private details. */
  readComments: boolean
  staffHours: number
  /** Past journeys are forgotten after this many days. */
  journeyDays: number
}

export const defaultSettings: PlatformSettings = {
  announcement: null, signUps: true, newReports: true, alerts: { status: true, area: true, commute: true }, sure: 0.6, readComments: true, staffHours: 12, journeyDays: 365,
}
export const staffHourOptions = [4, 8, 12, 24]
export const journeyDayOptions = [30, 90, 365]
export const ANNOUNCEMENT_MAX = 160

/* ---------- Moderation ---------- */

/** Everything a moderator needs to decide about one thing. Several people can point at the same one. */
export interface ModerationCase {
  id: string
  /** `held` is a new report that no department has seen yet. */
  kind: 'held' | 'report' | 'comment'
  report: Report
  comment?: Comment
  flags: Flag[]
  at: number
}

const byTarget = (flags: Flag[]) => {
  const groups = new Map<string, Flag[]>()
  for (const f of flags) groups.set(`${f.kind}:${f.targetId}`, [...(groups.get(`${f.kind}:${f.targetId}`) ?? []), f])
  return groups
}

/** Open cases. Reports that are holding up a department come first, then whatever has waited longest. */
export function openCases(reports: Report[], comments: Comment[], flags: Flag[]): ModerationCase[] {
  const groups = byTarget(flags.filter((f) => !f.decision))
  const cases: ModerationCase[] = reports.filter(isHeld).map((report) => ({ id: `held-${report.id}`, kind: 'held', report, flags: groups.get(`report:${report.id}`) ?? [], at: report.createdAt }))
  for (const list of groups.values()) {
    const [first] = list
    const comment = first!.kind === 'comment' ? comments.find((c) => c.id === first!.targetId) : undefined
    const report = reports.find((r) => r.id === (comment ? comment.reportId : first!.targetId))
    // Its author may have deleted it since.
    if (!report || (first!.kind === 'comment' && (!comment || comment.deleted || comment.removed)) || (first!.kind === 'report' && (isHeld(report) || !isOpen(report)))) continue
    cases.push({ id: `${first!.kind}-${first!.targetId}`, kind: first!.kind, report, comment, flags: list, at: Math.min(...list.map((f) => f.at)) })
  }
  return cases.sort((a, b) => Number(b.kind === 'held') - Number(a.kind === 'held') || a.at - b.at)
}

/** Flags a moderator has dealt with, newest first. */
export const decidedFlags = (flags: Flag[]) => flags.filter((f) => f.decision).sort((a, b) => b.decision!.at - a.decision!.at)

/* ---------- Appeals ---------- */

export interface Appeal {
  id: string
  reportId: string
  citizenId: string
  body: string
  at: number
  decision?: { reopened: boolean; by: string; at: number; note: string }
}

export const APPEAL_MAX = 300
/** Long enough to notice, short enough that the street has not changed. */
export const APPEAL_DAYS = 14
const DAY = 86_400_000

/** The decision an appeal is against. */
export const refusalOf = (report: Pick<Report, 'history'>) => report.history.findLast((e) => e.status === 'rejected')

/** One appeal for each refusal, by the person who sent the report. */
export function mayAppeal(report: Report, appeals: Appeal[], viewerId: string | null, now: number): boolean {
  const refusal = refusalOf(report)
  return report.status === 'rejected' && report.authorId === viewerId && Boolean(refusal) && now - refusal!.at <= APPEAL_DAYS * DAY && !appeals.some((a) => a.reportId === report.id && a.at >= refusal!.at)
}

/** Shared by every box where someone explains themselves in public. */
export function reasonProblem(text: string, max = APPEAL_MAX): string | null {
  const body = text.trim()
  if (body.length < 10) return body ? 'Say a little more, so it makes sense to someone who was not there.' : 'Write a sentence first.'
  if (body.length > max) return `Shorten this to ${max} characters.`
  const detail = privateDetailIn(body)
  return detail && `Remove the ${detail}.`
}

export const openAppeals = (appeals: Appeal[]) => appeals.filter((a) => !a.decision).sort((a, b) => a.at - b.at)

/* ---------- Staff verification ---------- */

export interface StaffRequest {
  id: string
  name: string
  staffNo: string
  email: string
  title: string
  departmentId: DepartmentId
  at: number
  decision?: { approved: boolean; by: string; at: number; note?: string }
}

/** One line of the staff list a department sends to the platform. */
export interface RosterLine {
  staffNo: string
  name: string
  departmentId: DepartmentId
}

export type StaffCheckId = 'roster' | 'name' | 'email' | 'unused'
export interface StaffCheck {
  id: StaffCheckId
  ok: boolean
  text: string
}

/** "K-Electric" sends mail from kelectric.example. */
export const mailDomain = (department: Pick<Department, 'shortName'>) => `${department.shortName.toLowerCase().replace(/[^a-z]+/g, '')}.example`
const plain = (text: string) => text.toLowerCase().replace(/[^a-z]+/g, ' ').trim()

/** Facts to compare before anyone gets the keys. The administrator still decides. */
export function checkStaff(request: StaffRequest, department: Department | undefined, roster: RosterLine[], officials: Pick<Official, 'staffNo' | 'name'>[]): StaffCheck[] {
  const line = roster.find((r) => r.staffNo === request.staffNo && r.departmentId === request.departmentId)
  const holder = officials.find((o) => o.staffNo === request.staffNo)
  const domain = department ? mailDomain(department) : ''
  return [
    { id: 'roster', ok: Boolean(line), text: line ? `${request.staffNo} is on the ${department?.shortName} staff list` : `${request.staffNo} is not on the ${department?.shortName ?? 'department'} staff list` },
    { id: 'name', ok: Boolean(line) && plain(line!.name) === plain(request.name), text: !line ? 'No name to compare with' : plain(line.name) === plain(request.name) ? 'The name matches the staff list' : `The staff list says ${line.name}` },
    { id: 'email', ok: request.email.toLowerCase().endsWith(`@${domain}`), text: request.email.toLowerCase().endsWith(`@${domain}`) ? 'A department email address' : `Not an address at ${domain}` },
    { id: 'unused', ok: !holder, text: holder ? `${holder.name} already signs in with this number` : 'Nobody else uses this number' },
  ]
}

export function staffRequestProblems(r: Pick<StaffRequest, 'name' | 'staffNo' | 'email' | 'title' | 'departmentId'>): Partial<Record<keyof StaffRequest, string>> {
  return {
    ...(r.name.trim().length < 3 && { name: 'Enter your full name, as on your staff card.' }),
    ...(!/^[A-Z]{2,6}-\d{4}$/.test(r.staffNo) && { staffNo: 'Enter the number on your card, such as KWSC-1042.' }),
    ...(!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(r.email.trim()) && { email: 'Enter your work email address.' }),
    ...(r.title.trim().length < 3 && { title: 'Say what you do there.' }),
    ...(!r.departmentId && { departmentId: 'Choose your department.' }),
  }
}

export const openRequests = (requests: StaffRequest[]) => requests.filter((r) => !r.decision).sort((a, b) => a.at - b.at)

/* ---------- Citizens ---------- */

export const isSuspended = (citizen: Pick<Citizen, 'suspension'> | null | undefined, now: number) => Boolean(citizen?.suspension && (citizen.suspension.until === null || citizen.suspension.until > now))

export interface Standing {
  reports: number
  /** Reports a department accepted, against those it or a moderator turned down. */
  accepted: number
  refused: number
  confirmed: number
  comments: number
  removed: number
  lastSeen: number
}

/** What one person has done here, counted from the public record. */
export function standingOf(citizen: Citizen, data: { reports: Report[]; comments: Comment[]; confirmed: string[] }): Standing {
  const reports = data.reports.filter((r) => r.authorId === citizen.id)
  const comments = data.comments.filter((c) => c.authorId === citizen.id && !c.official)
  return {
    reports: reports.length,
    accepted: reports.filter((r) => r.history.some((e) => e.status === 'assigned')).length,
    refused: reports.filter((r) => r.status === 'rejected').length,
    confirmed: data.confirmed.length,
    comments: comments.filter((c) => !c.deleted && !c.removed).length,
    removed: comments.filter((c) => c.removed).length,
    lastSeen: Math.max(citizen.joinedAt, ...reports.map((r) => r.createdAt), ...comments.map((c) => c.createdAt)),
  }
}

/** One page of citizens, as a server counts them. */
export type CitizenShow = 'all' | 'look' | 'paused'
export interface CitizenPage {
  citizens: { citizen: Citizen; standing: Standing }[]
  /** How many match the search. */
  total: number
  /** How many there are of each kind, whatever is searched for. */
  counts: Record<CitizenShow, number>
  next: string | null
}

/** What a server runs on. */
export interface PlatformHealth {
  database: { ok: boolean; ms: number }
  /** Sealed decisions in the audit log. */
  entries: number
  ai: { model: boolean; spent: number; budget: number }
  mail: 'sent' | 'screen' | 'none'
  photos: 'cloud' | 'disk'
  push: boolean
}

/* ---------- Departments ---------- */

export const departmentIdFor = (shortName: string) => shortName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function departmentProblems({ name, shortName, remit }: Pick<Department, 'name' | 'shortName' | 'remit'>, others: Department[]): Partial<Record<'name' | 'shortName' | 'remit', string>> {
  const taken = others.some((d) => departmentIdFor(d.shortName) === departmentIdFor(shortName))
  return {
    ...(name.trim().length < 5 && { name: 'Enter the full name of the department.' }),
    ...(!departmentIdFor(shortName) || shortName.trim().length > 16 ? { shortName: 'Use a short name of up to 16 characters.' } : taken && { shortName: 'Another department uses this short name.' }),
    ...(remit.trim().length < 5 && { remit: 'Say what it looks after.' }),
  }
}
