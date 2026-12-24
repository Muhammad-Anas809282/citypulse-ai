import { z } from 'zod'
import { capabilities, type Capability } from '@/domain/access'
import type { AuditEntry } from '@/domain/audit'
import { KARACHI_TIME, onClock } from '@/domain/clock'
import { travelModes, type TravelMode } from '@/domain/commute'
import { messageFor } from '@/domain/messages'
import { isSuspended, rulesProblem, staffRequestProblems, WADE_RANGE, type PlatformRules } from '@/domain/platform'
import { priorityPoints, type FactorId } from '@/domain/priority'
import { hoursAsText, severityMeta, severityOrder } from '@/domain/report'
import type { Severity } from '@/domain/types'
import { room } from '../../core/deps'
import type { PlatformDoc } from '../../core/docs'
import { refuse } from '../../core/errors'
import { tell } from '../../core/notify'
import { currentPlatform } from '../../core/platform'
import { cutOff, endAllSessions } from '../../core/who'
import { aboutCitizen, Note, Power, powers as every, reasonIn, tellAll, tellOffice, type Entry, type Step } from './common'

/**
 * The changes that may need a second administrator. Each is prepared first: checked against the rules and put
 * into words. The same preparation runs again when somebody agrees, because the city has moved on since.
 */

export interface Change {
  /** What it is about. One change to a thing may wait at a time. */
  targetId: string
  entry: Entry
  /** Whether another administrator has to agree. */
  two: boolean
  /** What to remember with a proposal, when the request alone is not enough. */
  keep?: Record<string, unknown>
  apply: () => Promise<void>
}
type Prepare<B> = (step: Step, body: B) => Promise<Change>

const DAY = 86_400_000

/* ---------- The rules ---------- */

const factors = Object.keys(priorityPoints) as [FactorId, ...FactorId[]]
export const RulesBody = z.strictObject({
  rules: z.strictObject({
    points: z.record(z.enum(factors), z.number().int()),
    targets: z.record(z.enum(severityOrder as [Severity, ...Severity[]]), z.number().int().max(8760)),
    wade: z.record(z.enum(travelModes as [TravelMode, ...TravelMode[]]), z.number().int().max(WADE_RANGE[1])),
  }),
  note: Note.optional(),
  version: z.number().int(),
})

const factorText: Record<FactorId, string> = { severity: 'How serious', people: 'People affected', waiting: 'Time used', danger: 'Danger in the words', outlook: 'Getting worse', returned: 'Sent back' }
const modeText: Record<TravelMode, string> = { car: 'Car', motorbike: 'Motorbike', rickshaw: 'Rickshaw', bus: 'Bus', walk: 'Walk' }
/** What is different, in the words of the rules screen. */
const ruleChanges = (a: PlatformRules, b: PlatformRules): NonNullable<AuditEntry['changes']> => [
  ...factors.filter((f) => a.points[f] !== b.points[f]).map((f) => ({ label: factorText[f], before: String(a.points[f]), after: String(b.points[f]) })),
  ...severityOrder.filter((s) => a.targets[s] !== b.targets[s]).map((s) => ({ label: `${severityMeta[s].label} target`, before: hoursAsText(a.targets[s]), after: hoursAsText(b.targets[s]) })),
  ...travelModes.filter((m) => a.wade[m] !== b.wade[m]).map((m) => ({ label: `${modeText[m]} in water`, before: `${a.wade[m]} cm`, after: `${b.wade[m]} cm` })),
]

const olderRules = () => refuse.conflict('Somebody else changed the rules or settings. Open this again to see them.')

/** Puts new rules or settings in force, and keeps the ones before. */
export async function savePlatform({ deps, session, by }: Step, now: PlatformDoc, change: Partial<Pick<PlatformDoc, 'rules' | 'settings'>>) {
  const { _id, ...before } = now
  await deps.on('platformHistory').insertOne({ _id: `platform-${now.version}`, ...before }, { session })
  // When somebody was faster, no document has this version, and the insert meets theirs.
  await deps.on('platform').replaceOne({ _id, version: now.version }, { rules: now.rules, settings: now.settings, ...change, version: now.version + 1, changedBy: by.name, at: deps.now() }, { session, upsert: true })
}
export async function platformAt({ deps, session }: Step, version: number): Promise<PlatformDoc> {
  const now = await currentPlatform(deps, session)
  if (now.version !== version) throw olderRules()
  return now
}

const rules: Prepare<z.output<typeof RulesBody> & { was?: PlatformRules }> = async (step, body) => {
  // A setting that changed while a proposal waited does not matter. Other rules do.
  const now = body.was ? await currentPlatform(step.deps, step.session) : await platformAt(step, body.version)
  if (body.was && ruleChanges(body.was, now.rules).length) throw olderRules()
  const problem = rulesProblem(body.rules)
  if (problem) throw refuse.invalid(problem, { rules: problem })
  const changes = ruleChanges(now.rules, body.rules)
  if (!changes.length) throw refuse.invalid('These rules are already in force.')
  return {
    targetId: 'rules', two: true, keep: { was: now.rules },
    entry: { area: 'platform', action: 'Changed the priority rules', target: { kind: 'rules', id: 'rules', label: 'Priority rules' }, changes, ...(body.note && { note: body.note }) },
    apply: async () => {
      await savePlatform(step, now, { rules: body.rules })
      tellAll(step, 'platform')
    },
  }
}

/* ---------- Pausing someone ---------- */

export const PauseBody = z.strictObject({ days: z.number().int().min(1).max(365).nullable(), reason: Note })

const pause: Prepare<z.output<typeof PauseBody> & { citizenId: string }> = async (step, { citizenId, days, reason: said }) => {
  const { deps, session, later } = step
  const citizen = await deps.on('citizens').findOne({ _id: citizenId }, { session })
  if (!citizen) throw refuse.missing('This person')
  const reason = reasonIn(said, 'reason')
  const at = deps.now()
  // Only a pause that ends may be made longer, into one that does not.
  if (isSuspended(citizen, at) && (days !== null || citizen.suspension!.until === null)) throw refuse.conflict('This account is already paused.')
  const until = days === null ? null : at + days * DAY
  return {
    targetId: citizenId, two: days === null,
    entry: { area: 'people', action: days === null ? 'Paused an account' : `Paused an account for ${days} ${days === 1 ? 'day' : 'days'}`, target: aboutCitizen(citizen), note: reason },
    apply: async () => {
      await deps.on('citizens').updateOne({ _id: citizenId }, { $set: { suspension: { until, reason, at } } }, { session })
      // The message names a day by the server's own clock. Noon in Karachi is the same day on any clock this runs by.
      await tell(deps, session, later, [citizenId], 'account', messageFor({ type: 'suspension', citizenId, until: until && onClock(until, { hour: 12 }, KARACHI_TIME), reason })!)
      tellOffice(step, 'platform')
    },
  }
}

/* ---------- Staff and administrators ---------- */

const notYourself = () => refuse.forbidden('Nobody can change their own access.')
const aboutStaff = (s: { staffNo: string; name: string }) => ({ kind: 'staff' as const, id: s.staffNo, label: s.name })
/** Nobody hands out a power they do not hold themselves. */
function mayGive({ powers }: { powers: Capability[] }, given: Capability[]) {
  if (given.some((p) => !powers.includes(p))) throw refuse.forbidden('You can only give powers that you have yourself.')
}
const giver = async ({ deps, session, by }: Step) => (await deps.on('staff').findOne({ _id: by.id }, { session })) ?? { powers: [] }
/** Without what comes with the role anyway. */
const real = (list: Capability[]) => every.filter((p) => list.includes(p))
const powerList = (list: Capability[]) => list.map((p) => capabilities[p]).join(', ') || 'None'

export const AccessBody = z.strictObject({ allowed: z.boolean(), note: Note.optional() })

const access: Prepare<z.output<typeof AccessBody> & { staffId: string }> = async (step, { staffId, allowed, note: said }) => {
  const { deps, session, later } = step
  if (staffId === step.by.id) throw notYourself()
  const person = await deps.on('staff').findOne({ _id: staffId }, { session })
  if (!person) throw refuse.missing('This person')
  const note = allowed ? said || undefined : reasonIn(said)
  if (Boolean(person.revokedAt) !== allowed) throw refuse.conflict(allowed ? 'They can already sign in.' : 'Their access was already taken away.')
  if (allowed && person.role === 'admin') mayGive(await giver(step), real(person.powers))
  return {
    targetId: staffId, two: person.role === 'admin',
    entry: { area: 'people', action: allowed ? 'Gave access back' : 'Took access away', target: aboutStaff(person), ...(note && { note }) },
    apply: async () => {
      await deps.on('staff').updateOne({ _id: staffId }, { $set: { revokedAt: allowed ? null : deps.now() } }, { session })
      if (!allowed) {
        await endAllSessions(deps, 'staff', staffId, session)
        later(() => cutOff(deps, 'staff', staffId))
      }
      tellOffice(step, 'platform', 'directory')
    },
  }
}

export const PowersBody = z.strictObject({ powers: z.array(Power).min(1).max(10), note: Note.optional() })

const powersOf: Prepare<z.output<typeof PowersBody> & { staffId: string }> = async (step, { staffId, powers, note }) => {
  const { deps, session, later } = step
  if (staffId === step.by.id) throw notYourself()
  const person = await deps.on('staff').findOne({ _id: staffId, role: 'admin' }, { session })
  if (!person) throw refuse.missing('This administrator')
  const next = real(powers)
  mayGive(await giver(step), next.filter((p) => !person.powers.includes(p)))
  const [before, after] = [powerList(real(person.powers)), powerList(next)]
  if (before === after) throw refuse.invalid('They already have exactly these powers.')
  return {
    targetId: staffId, two: true,
    entry: { area: 'people', action: 'Changed what an administrator may do', target: aboutStaff(person), changes: [{ label: 'Powers', before, after }], ...(note && { note }) },
    apply: async () => {
      await deps.on('staff').updateOne({ _id: staffId }, { $set: { powers: next } }, { session })
      // Open connections were given their rooms by the old powers.
      later(() => deps.disconnect(room.staff(staffId)))
      tellOffice(step, 'directory')
    },
  }
}

export const AdministratorBody = z.strictObject({ staffNo: z.string().trim().max(20), name: z.string().trim().max(80), title: z.string().trim().max(80), workEmail: z.string().trim().toLowerCase().max(200), powers: z.array(Power).min(1).max(10), note: Note.optional() })

const administrator: Prepare<z.output<typeof AdministratorBody>> = async (step, { staffNo, name, title, workEmail, powers, note }) => {
  const { deps, session } = step
  // Administrators belong to no department, so that part of the rule is answered here.
  const { email, ...problems } = staffRequestProblems({ staffNo, name, title, email: workEmail, departmentId: 'none' })
  if (email || Object.keys(problems).length) throw refuse.invalid('Something is missing.', { ...problems, ...(email && { workEmail: email }) })
  if (await deps.on('staff').countDocuments({ staffNo }, { session, limit: 1 })) throw refuse.conflict('Somebody already signs in with this number.')
  const given = real(powers)
  mayGive(await giver(step), given)
  return {
    targetId: staffNo, two: true,
    entry: { area: 'people', action: 'Made an administrator', target: aboutStaff({ staffNo, name }), changes: [{ label: 'Powers', before: 'None', after: powerList(given) }], ...(note && { note }) },
    apply: async () => {
      await deps.on('staff').insertOne({ _id: `admin-${staffNo.toLowerCase()}`, staffNo, name, title, role: 'admin', departmentId: null, zoneId: null, workEmail, powers: given, revokedAt: null }, { session })
      tellOffice(step, 'directory')
    },
  }
}

/** Every kind, with the power it needs from whoever asks and from whoever agrees. */
export const kinds = {
  rules: { needs: 'platform.configure', prepare: rules },
  pause: { needs: 'people.manage', prepare: pause },
  access: { needs: 'people.manage', prepare: access },
  powers: { needs: 'people.manage', prepare: powersOf },
  administrator: { needs: 'people.manage', prepare: administrator },
} as const satisfies Record<string, { needs: Capability; prepare: Prepare<never> }>
export type Kind = keyof typeof kinds
export type BodyOf<K extends Kind> = Parameters<(typeof kinds)[K]['prepare']>[1]
