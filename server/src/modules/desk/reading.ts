import type { Filter } from 'mongodb'
import { zoneFor } from '@/domain/city'
import { isOpen } from '@/domain/community'
import { recordOf, WEEK, type JobRecord } from '@/domain/performance'
import { disputeReasons } from '@/domain/report'
import { out } from '../../core/db'
import type { Deps } from '../../core/deps'
import type { ReportDoc } from '../../core/docs'
import { visibleTo } from '../../core/views'
import { officerView, orderView, type Desk } from './own'

/** The performance screens look back this far. */
const WEEKS = 12

/** Reports of this department with anything that happened in the last twelve weeks. */
const recent = (deps: Deps): Filter<ReportDoc> => {
  const since = deps.now() - WEEKS * WEEK
  return { $or: [{ createdAt: { $gte: since } }, { 'history.at': { $gte: since } }] }
}
const own = (desk: Desk, more: Filter<ReportDoc>): Filter<ReportDoc> => ({ $and: [visibleTo(desk), { departmentId: desk.departmentId }, more] })

const ordersFor = async (deps: Deps, desk: Desk, reportIds: string[]) =>
  Object.fromEntries((await deps.on('workOrders').find({ departmentId: desk.departmentId, reportId: { $in: reportIds } }).toArray()).map((o) => [o.reportId, orderView(o)]))

/** What the desk works with, beside the reports themselves. An order of a report that was passed on stays here, unseen. */
export async function deskOf(deps: Deps, desk: Desk) {
  const [officers, reports, read] = await Promise.all([
    deps.on('officers').find({ departmentId: desk.departmentId }).sort({ name: 1 }).toArray(),
    // Work that is still open counts however old it is.
    deps.on('reports').find(own(desk, { $or: [recent(deps), { status: { $nin: ['confirmed', 'rejected'] } }] }), { projection: { status: 1, risk: 1 } }).toArray(),
    deps.on('deskReads').findOne({ staffId: desk.staffId, departmentId: desk.departmentId }),
  ])
  return {
    officers: officers.map(officerView),
    orders: await ordersFor(deps, desk, reports.map((r) => r._id)),
    seen: read ? { [desk.departmentId]: read.seenAt } : {},
    risks: Object.fromEntries(reports.flatMap((r) => (isOpen(r) && r.risk ? [[r._id, r.risk]] : []))),
  }
}

/** Real jobs as rows to count. */
export async function historyOf(deps: Deps, desk: Desk): Promise<JobRecord[]> {
  const [reports, zones] = await Promise.all([
    deps.on('reports').find(own(desk, recent(deps))).sort({ createdAt: -1 }).toArray(),
    deps.on('zones').find({ departmentId: desk.departmentId }).toArray(),
  ])
  const orders = await ordersFor(deps, desk, reports.map((r) => r._id))
  const offices = zones.map(out)
  return reports.map((r) => recordOf(out(r), orders[r._id], (r.districtId && zoneFor(offices, desk.departmentId, r.districtId)?.id) ?? '', disputeReasons, r.districtId ?? undefined))
}

export async function markSeen(deps: Deps, desk: Desk) {
  const { staffId, departmentId } = desk
  const seenAt = deps.now()
  await deps.on('deskReads').updateOne({ _id: `${staffId}:${departmentId}` }, { $set: { staffId, departmentId, seenAt } }, { upsert: true })
  return { seen: { [departmentId]: seenAt } }
}
