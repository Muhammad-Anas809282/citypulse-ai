import { stageOf, type WorkNote, type WorkOrder } from '@/domain/operations'
import type { JobRecord } from '@/domain/performance'
import type { RiskReading } from '@/domain/priority'
import type { Comment, DepartmentId, Report, StatusEvent } from '@/domain/types'
import type { OperationsSnapshot } from '../operations'
import type { CityDataSource } from '../source'
import { http, ServerRefusal } from './http'

/**
 * B6. What departments do, answered by the server.
 *
 * The screens change a whole work order and hand it over. Two people can work on the same job, so only what
 * this press changed is sent. One press can also make two calls, such as `moveReport` and then `saveOrder`.
 * Calls about one report in the same moment are therefore gathered and sent as one request, and requests
 * about one report wait for each other. Steps, lines and updates keep the ids the screens gave them, so
 * whatever comes back over the live line, or is sent twice, is recognised.
 */

/** `GET /desk`. `seen` is when this official last looked, and `risks` what the AI made of the danger in open reports. */
export interface DeskSnapshot extends OperationsSnapshot {
  seen: Partial<Record<DepartmentId, number>>
  risks: Record<string, RiskReading>
}

/* ---------- What a press changed ---------- */

/**
 * Each order as the screens last had it. Not as the server last had it: measured against a colleague's newer
 * order, everything these screens do not know yet would look like something this person took away.
 */
let shown = new Map<string, WorkOrder>()
let known = false
let loading = 0
const loadDesk = async () => {
  const mine = ++loading
  const desk = await http.get<DeskSnapshot>('/desk')
  // The screens leave out an answer that a newer question has overtaken, so it is left out here too.
  if (mine === loading) {
    shown = new Map(Object.entries(desk.orders))
    known = true
  }
  return desk
}

interface Edits {
  plan?: { officerId: string; plannedFor: number; instructions: string }
  steps: Record<string, boolean>
  lines: WorkNote[]
}
/** Messages from a crew came from the server, so they are never sent back to it. */
const fromCrew = (line: WorkNote) => line.id.startsWith('field-')

export function editsBetween(before: WorkOrder | undefined, after: WorkOrder): Edits {
  // An order of the department that had the report before is not this one.
  const old = before?.departmentId === after.departmentId ? before : undefined
  const { officerId, plannedFor, instructions } = after
  const planned = officerId !== (old?.officerId ?? null) || plannedFor !== (old?.plannedFor ?? null) || instructions !== (old?.instructions ?? '')
  const was = old?.done ?? []
  return {
    ...(planned && officerId && plannedFor !== null && { plan: { officerId, plannedFor, instructions } }),
    steps: Object.fromEntries([...after.done.filter((s) => !was.includes(s)).map((s) => [s, true] as const), ...was.filter((s) => !after.done.includes(s)).map((s) => [s, false] as const)]),
    lines: after.log.filter((l) => !fromCrew(l) && !old?.log.some((o) => o.id === l.id)),
  }
}

/* ---------- One press, one request ---------- */

interface Press {
  move?: { report: Report; event: StatusEvent }
  update?: Comment
  remind?: boolean
  orders: { before: WorkOrder | undefined; after: WorkOrder; known: boolean }[]
  /** The step, the public word or the reminder is saved. */
  said: Promise<void>
  /** The work order is saved too. */
  kept: Promise<void>
}
const pressing = new Map<string, Press>()
const queues = new Map<string, Promise<void>>()

/** The press going on for this report. It ends when the screen has made all its calls, and is sent after the ones before it. */
function pressOn(reportId: string): Press {
  const going = pressing.get(reportId)
  if (going) return going
  const said = (queues.get(reportId) ?? Promise.resolve()).then(() => say(reportId, press))
  const kept = said.then((left) => keep(reportId, left))
  const press: Press = { orders: [], said: said.then(() => undefined), kept }
  pressing.set(reportId, press)
  queueMicrotask(() => pressing.delete(reportId))
  // Whoever made a call hears when it fails. Nobody may be listening to the other half.
  press.said.catch(() => undefined)
  const over = kept.catch(() => undefined).then(() => { if (queues.get(reportId) === over) queues.delete(reportId) })
  queues.set(reportId, over)
  return press
}

/** Sends what the public hears about, with everything the server changes in the same go. Returns what is still to be saved. */
async function say(reportId: string, { move, update, remind, orders }: Press): Promise<Edits> {
  const at = `/reports/${encodeURIComponent(reportId)}`
  // An order kept in this browser from an earlier visit has nothing to be compared with yet.
  const fresh = orders.some((o) => !o.known) ? (await http.get<DeskSnapshot>('/desk')).orders[reportId] : undefined
  const edits = orders.map((o) => editsBetween(o.known ? o.before : fresh, o.after))
  const lines = edits.flatMap((e) => e.lines)
  let plan = edits.findLast((e) => e.plan)?.plan
  let steps: Edits['steps'] = Object.assign({}, ...edits.map((e) => e.steps))

  if (move) {
    const { report, event: { id, status, note = '', media, passedTo } } = move
    const last = report.history.at(-1)
    const latest = orders.at(-1)?.after
    // Work that came back goes out again with a plan, also when it is the same officer at the same hour.
    if (status === 'assigned' && stageOf(report, undefined) === 'returned' && latest?.officerId && latest.plannedFor !== null) plan = { officerId: latest.officerId, plannedFor: latest.plannedFor, instructions: latest.instructions }
    // The server writes the line that belongs to a step, and ticks or clears the list, together with the step.
    const own = lines.pop()
    await http.post(`${at}/moves`, { id, after: last?.id ?? null, status, note, media, passedTo, lineId: own?.id, ...(status === 'assigned' && { plan }) }, { key: id })
    if (status === 'assigned') plan = undefined
    if (status !== 'in_progress') steps = {}
  }
  if (update) {
    // A line that is shared is the update itself. The server keeps both, so there is never one without the other.
    const i = lines.findLastIndex((l) => l.shared && l.body === update.body)
    const [own] = i < 0 ? [] : lines.splice(i, 1)
    await http.post(`${at}/updates`, { id: update.id, body: update.body, lineId: own?.id }, { key: update.id })
  }
  if (remind) {
    const own = lines.pop()
    await http.post(`${at}/reminders`, { lineId: own?.id }, { key: own?.id })
  }
  return { plan, steps, lines }
}

/** Sends the changes that only the department sees. */
async function keep(reportId: string, { plan, steps, lines }: Edits): Promise<void> {
  const at = `/orders/${encodeURIComponent(reportId)}`
  if (plan || Object.keys(steps).length) {
    const own = plan && lines.pop()
    await http.patch(at, { ...plan, ...(Object.keys(steps).length && { steps }), lineId: own?.id })
  }
  // Whatever is left was written by hand.
  for (const { id, body } of lines) await http.post(`${at}/log`, { id, body }, { key: id })
}

/* ---------- Road notices ---------- */

const reportOf = (noticeId: string) => encodeURIComponent(noticeId.replace(/^notice-/, ''))
/** The screens write the whole title. The server writes it again itself, from the road's name. */
const roadIn = (title: string) => title.replace(/, (one lane )?closed for repairs$/, '')

/** Past jobs belong to a desk or to the city's office. The server knows which of the two is asking. */
const loadHistory = () =>
  http.get<JobRecord[]>('/desk/history').catch((error) => {
    if (error instanceof ServerRefusal && error.status === 403) return http.get<JobRecord[]>('/admin/history')
    throw error
  })

type Calls = 'loadOperations' | 'loadHistory' | 'moveReport' | 'postUpdate' | 'remindAuthor' | 'saveOrder' | 'saveOfficer' | 'saveRoadNotice' | 'removeRoadNotice' | 'markDeskSeen'
export const desk: Pick<CityDataSource, Calls> = {
  loadOperations: loadDesk,
  loadHistory,
  moveReport: (report, event) => {
    const press = pressOn(report.id)
    press.move = { report, event }
    return press.said
  },
  postUpdate: (comment, report) => {
    const press = pressOn(report.id)
    press.update = comment
    return press.said
  },
  remindAuthor: (report) => {
    const press = pressOn(report.id)
    press.remind = true
    return press.said
  },
  saveOrder: (order) => {
    const { reportId } = order
    const press = pressOn(reportId)
    const before = shown.get(reportId)
    press.orders.push({ before, after: order, known: known || Boolean(before) })
    shown.set(reportId, order)
    // The screens put back what they had when a press is refused, so that is what the next one is measured against.
    return press.kept.catch((error) => {
      if (before) shown.set(reportId, before)
      else shown.delete(reportId)
      throw error
    })
  },
  // Only who is working today. The rest of an officer's record belongs to the administrators.
  saveOfficer: ({ id, onShift }) => http.patch(`/officers/${encodeURIComponent(id)}`, { onShift }),
  saveRoadNotice: ({ id, hazard, until, title, path }) => http.put(`/reports/${reportOf(id)}/road-notice`, { hazard, until, road: roadIn(title), path }),
  removeRoadNotice: (id) => http.delete(`/reports/${reportOf(id)}/road-notice`),
  // The server knows whose desk it is, and what time it is.
  markDeskSeen: () => http.put('/desk/seen'),
}
