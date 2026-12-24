import type { ClientSession } from 'mongodb'
import { z } from 'zod'
import type { Deps } from '../../core/deps'
import { refuse } from '../../core/errors'
import { officerView, type Desk } from './own'

export const Nothing = z.strictObject({})
export const Shift = z.strictObject({ onShift: z.boolean() })

const DAY = 86_400_000
/** As long as the box on the screen allows. */
const INSTRUCTIONS_MAX = 400
/** Who goes, when, and what they are told. */
export const Plan = z.strictObject({ officerId: z.string().min(1).max(80), plannedFor: z.int(), instructions: z.string().trim().max(INSTRUCTIONS_MAX) })
export type Plan = z.output<typeof Plan>

/** The officer's name, if this visit can be planned. Someone who went off shift may keep the job they have, but gets no new one. */
export async function checkVisit(deps: Deps, session: ClientSession, desk: Desk, officerId: string, plannedFor: number, current: string | null): Promise<string> {
  const officer = await deps.on('officers').findOne({ _id: officerId, departmentId: desk.departmentId }, { session })
  if (!officer) throw refuse.invalid('Choose an officer of your own department.', { officerId: 'Not on your list.' })
  if (!officer.onShift && officerId !== current) throw refuse.conflict(`${officer.name} is off shift now. Choose someone else.`)
  // "Now" is when the form was opened, which can be a while ago.
  if (plannedFor < deps.now() - DAY / 2 || plannedFor > deps.now() + 60 * DAY) throw refuse.invalid('Choose a time in the coming days.', { plannedFor: 'Too early or too late.' })
  return officer.name
}

export async function setShift(deps: Deps, desk: Desk, officerId: string, { onShift }: z.output<typeof Shift>) {
  const officer = await deps.on('officers').findOneAndUpdate({ _id: officerId, departmentId: desk.departmentId }, { $set: { onShift } }, { returnDocument: 'after' })
  if (!officer) throw refuse.missing('This officer')
  return { officer: officerView(officer) }
}
