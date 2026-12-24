import { randomUUID } from 'node:crypto'
import type { ClientSession } from 'mongodb'
import { privateDetailIn } from '@/domain/community'
import { newOrder, orderIdFor, type Officer, type WorkNote, type WorkOrder } from '@/domain/operations'
import type { DepartmentId } from '@/domain/types'
import { isTaken } from '../../core/db'
import type { Deps } from '../../core/deps'
import type { ReportDoc, Schema } from '../../core/docs'
import { refuse } from '../../core/errors'
import { visibleTo } from '../../core/views'
import type { StaffWho } from '../../core/who'

/** What every part of the desk needs: the official, their own report, and its work order. */

export type Desk = StaffWho & { departmentId: DepartmentId }

/** A report this official may work on. One that has just been passed on by their own department is news to them, not a wrong door. */
export async function ownReport(deps: Deps, desk: Desk, reportId: string, session?: ClientSession): Promise<ReportDoc> {
  const doc = await deps.on('reports').findOne({ $and: [{ _id: reportId }, visibleTo(desk)] }, { session })
  if (!doc) throw refuse.missing('This report')
  if (doc.departmentId === desk.departmentId) return doc
  throw doc.history.some((e) => e.by === desk.departmentId && e.passedTo) ? refuse.conflict('Another department has this report now.') : refuse.forbidden('This report belongs to another department.')
}

/** Two first writes can both try to make the same work order. The one that lost finds it there the second time. */
export const settled = <T>(work: () => Promise<T>): Promise<T> => work().catch((error) => { if (isTaken(error)) return work(); throw error })

export const nameOf = async (deps: Deps, session?: ClientSession) => {
  const names = new Map((await deps.on('departments').find({}, { session, projection: { shortName: 1 } }).toArray()).map((d) => [d._id, d.shortName]))
  return (id: DepartmentId) => names.get(id) ?? 'The department'
}

/** What is wrong with words that everyone will read, beyond their length. */
export function publicProblem(text: string): string | null {
  const detail = privateDetailIn(text)
  return detail && `Remove the ${detail}. This is public.`
}

/* ---------- Work orders ---------- */

/** Names its fields, like every view. The crew's number is the same whichever department has the job. */
export const orderView = ({ reportId, departmentId, officerId, plannedFor, instructions, createdAt, done, log, remindedAt }: Schema['workOrders']): WorkOrder => ({ id: orderIdFor(reportId), reportId, departmentId, officerId, plannedFor, instructions, createdAt, done, log, remindedAt })
export const officerView = ({ _id, name, post, departmentId, zoneId, skills, capacity, onShift, at }: Schema['officers']): Officer => ({ id: _id, name, post, departmentId, zoneId, skills, capacity, onShift, at })

/**
 * One line of the log. The website may choose its id, so a line that is sent again, or that is already on
 * someone's screen, is never there twice. Who wrote it and when are always the server's to say.
 */
export const lineBy = (deps: Deps, desk: Desk, body: string, { id = randomUUID(), shared = false }: { id?: string; shared?: boolean } = {}): WorkNote => ({ id, at: deps.now(), by: desk.name, body, shared })

/**
 * Changes a report's work order, making it first if there is none. Always inside `together`: whoever writes
 * second is made to read again, so nothing is overwritten and no line of the log is lost.
 */
export async function editOrder(deps: Deps, session: ClientSession, report: ReportDoc, edit: (order: WorkOrder) => { set?: Partial<Pick<WorkOrder, 'officerId' | 'plannedFor' | 'instructions' | 'createdAt' | 'done' | 'remindedAt'>>; line?: WorkNote }): Promise<WorkOrder> {
  const orders = deps.on('workOrders')
  const key = { reportId: report._id, departmentId: report.departmentId }
  const { officerId, plannedFor, instructions, createdAt, done, log } = newOrder({ id: report._id, departmentId: report.departmentId }, deps.now())
  // Two departments can each have had the same report, so the department is part of the stored id.
  await orders.updateOne(key, { $setOnInsert: { _id: `${orderIdFor(report._id)}:${report.departmentId}`, officerId, plannedFor, instructions, createdAt, done, log } }, { upsert: true, session })
  const before = orderView((await orders.findOne(key, { session }))!)
  const { set = {}, line } = edit(before)
  const add = line && !before.log.some((l) => l.id === line.id) ? line : undefined
  if (!add && !Object.keys(set).length) return before
  const after = await orders.findOneAndUpdate(key, { ...(Object.keys(set).length && { $set: set }), ...(add && { $push: { log: add } }) }, { session, returnDocument: 'after' })
  return orderView(after!)
}
