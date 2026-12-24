import { z } from 'zod'
import { checklists } from '@/config/work'
import { NOTE_MAX, stageOf, type WorkOrder } from '@/domain/operations'
import type { Deps } from '../../core/deps'
import { refuse } from '../../core/errors'
import { checkVisit, Plan } from './crew'
import { editOrder, lineBy, ownReport, settled, type Desk } from './own'

/** Small changes, never a whole order, so two people can work on the same job without undoing each other. */
export const Changes = Plan.partial().extend({
  /** Only the steps that were ticked or unticked. */
  steps: z.record(z.string().max(40), z.boolean()).optional(),
  /** The website's id for the line a new plan writes in the log. */
  lineId: z.uuid().optional(),
}).strict()
export const Line = z.strictObject({ id: z.uuid().optional(), body: z.string().trim().min(1, 'Write something first.').max(NOTE_MAX, `Shorten this to ${NOTE_MAX} characters.`) })

export const changeOrder = (deps: Deps, desk: Desk, reportId: string, { steps = {}, lineId, ...plan }: z.output<typeof Changes>): Promise<{ order: WorkOrder }> =>
  settled(() => deps.together(async (session) => {
    const report = await ownReport(deps, desk, reportId, session)
    if (report.status !== 'assigned' && report.status !== 'in_progress') throw refuse.conflict(report.status === 'submitted' || report.status === 'under_review' ? 'Accept the report first.' : 'This job is not open any more.')
    const known = checklists[report.category].map((s) => s.id)
    if (Object.keys(steps).some((s) => !known.includes(s))) throw refuse.invalid('That step is not on the list for this job.')
    const planned = Object.values(plan).some((v) => v !== undefined)
    const now = await deps.on('workOrders').findOne({ reportId, departmentId: desk.departmentId }, { session })
    if (planned && stageOf(report, now ?? undefined) === 'returned') throw refuse.conflict('The citizen sent this work back. Take it on again first.')
    const [officerId, plannedFor] = [plan.officerId ?? now?.officerId, plan.plannedFor ?? now?.plannedFor]
    if (planned && !officerId) throw refuse.invalid('Choose an officer.', { officerId: 'Choose an officer.' })
    // An old time that nobody is changing is not checked again.
    const name = planned && officerId ? await checkVisit(deps, session, desk, officerId, plan.plannedFor ?? deps.now(), now?.officerId ?? null) : ''
    const order = await editOrder(deps, session, report, (before) => ({
      set: {
        ...(planned && { officerId, plannedFor: plannedFor ?? null, instructions: plan.instructions ?? before.instructions }),
        ...(Object.keys(steps).length && { done: [...before.done.filter((s) => steps[s] !== false), ...known.filter((s) => steps[s] && !before.done.includes(s))] }),
      },
      line: planned ? lineBy(deps, desk, before.officerId === officerId ? 'Changed the visit.' : `Given to ${name}.`, { id: lineId }) : undefined,
    }))
    return { order }
  }))

/** A private line. What the public should read goes through `postUpdate`, which writes both at once. */
export const addLine = (deps: Deps, desk: Desk, reportId: string, { id, body }: z.output<typeof Line>): Promise<{ order: WorkOrder }> =>
  settled(() => deps.together(async (session) => {
    const report = await ownReport(deps, desk, reportId, session)
    return { order: await editOrder(deps, session, report, () => ({ line: lineBy(deps, desk, body, { id }) })) }
  }))
