import { readPerformance, type Finding } from '@/data/ai/performance'
import { zoneFor } from '@/domain/city'
import type { WorkOrder } from '@/domain/operations'
import { DAY, recordOf, type Span } from '@/domain/performance'
import { disputeReasons } from '@/domain/report'
import { out } from '../../core/db'
import type { Deps } from '../../core/deps'
import { asReport, zonesOf } from './city'

/** Work that was finished in a period can have come in long before it. */
const EARLIER = 120 * DAY

/** What stands out in one department's figures, counted from its own reports and orders. With a zone, only that zone. */
export async function findingsOf(deps: Deps, departmentId: string, { span, before, zoneId }: { span: Span; before: Span; zoneId: string | null }): Promise<Finding[]> {
  const [docs, orders, zones] = await Promise.all([
    deps.on('reports').find({ departmentId, visibility: 'public', createdAt: { $gte: Math.min(span.from, before.from) - EARLIER } }, { projection: { departmentId: 1, districtId: 1, category: 1, severity: 1, status: 1, createdAt: 1, history: 1 } }).toArray(),
    deps.on('workOrders').find({ departmentId }, { projection: { reportId: 1, departmentId: 1, officerId: 1 } }).toArray(),
    zonesOf(deps, departmentId),
  ])
  const orderOf = new Map(orders.map((o) => [o.reportId, out(o) as WorkOrder]))
  const records = docs
    .map((d) => recordOf(asReport(d), orderOf.get(d._id), (d.districtId && zoneFor(zones, departmentId, d.districtId)?.id) || '', disputeReasons, d.districtId ?? undefined))
    .filter((r) => zoneId === null || r.zoneId === zoneId)
  return readPerformance(records, span, before, zoneId === null ? zones : [])
}
