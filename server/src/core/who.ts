import type { CookieOptions, RequestHandler, Response } from 'express'
import type { ClientSession } from 'mongodb'
import { can, type Capability } from '@/domain/access'
import { isSuspended } from '@/domain/platform'
import type { DepartmentId } from '@/domain/types'
import { hashOf, newToken } from './crypto'
import { room, type Deps } from './deps'
import type { CitizenDoc, SessionDoc } from './docs'
import { refuse } from './errors'
import { currentPlatform } from './platform'

/** Who is asking. Always from the session, never from what was sent. */
export type Guest = { kind: 'guest'; sessionId?: undefined }
export type CitizenWho = { kind: 'citizen'; citizenId: string; sessionId: string }
export type StaffWho = { kind: 'staff'; staffId: string; name: string; role: 'official' | 'admin'; departmentId: DepartmentId | null; zoneId: string | null; powers: Capability[]; sessionId: string }
export type Who = Guest | CitizenWho | StaffWho

const HOUR = 3_600_000
const CITIZEN_DAYS = 30
export const cookieName = (deps: Pick<Deps, 'config'>) => (deps.config.NODE_ENV === 'production' ? '__Host-citypulse' : 'citypulse')
const cookie = (deps: Pick<Deps, 'config'>): CookieOptions => ({ httpOnly: true, secure: deps.config.NODE_ENV === 'production', sameSite: 'lax', path: '/' })

const readCookie = (header: string | undefined, name: string) => header?.split(';').map((c) => c.trim().split('=')).find(([k]) => k === name)?.[1]
const idOf = (deps: Pick<Deps, 'config'>, token: string) => hashOf(deps.config.APP_SECRET, 'session', token)

/** The session behind a stored id, with everything that can end it checked now. */
export async function whoIs(deps: Deps, sessionId: string): Promise<Who> {
  const session = await deps.on('sessions').findOne({ _id: sessionId })
  if (!session || session.expiresAt.getTime() <= deps.now()) return { kind: 'guest' }
  if (session.kind === 'citizen') return { kind: 'citizen', citizenId: session.subjectId, sessionId }
  const [person, { settings }] = await Promise.all([deps.on('staff').findOne({ _id: session.subjectId }), currentPlatform(deps)])
  // A shorter shift set by an administrator also shortens the sessions that are already open.
  if (!person || person.revokedAt || deps.now() - session.createdAt >= settings.staffHours * HOUR) return { kind: 'guest' }
  return { kind: 'staff', staffId: person._id, name: person.name, role: person.role, departmentId: person.departmentId, zoneId: person.zoneId, powers: person.powers, sessionId }
}

export const findWho = (deps: Deps): RequestHandler => async (req, res, next) => {
  const token = readCookie(req.get('cookie'), cookieName(deps))
  res.locals.who = token ? await whoIs(deps, idOf(deps, token)) : { kind: 'guest' }
  next()
}
export const who = (res: Response): Who => res.locals.who ?? { kind: 'guest' }

/** Starts a session and hands over its cookie. Whoever was signed in on this browser before is signed out. */
export async function startSession(deps: Deps, res: Response, kind: SessionDoc['kind'], subjectId: string): Promise<void> {
  const before = who(res)
  if (before.sessionId) await deps.on('sessions').deleteOne({ _id: before.sessionId })
  const token = newToken()
  const now = deps.now()
  const life = kind === 'citizen' ? CITIZEN_DAYS * 24 * HOUR : (await currentPlatform(deps)).settings.staffHours * HOUR
  await deps.on('sessions').insertOne({ _id: idOf(deps, token), kind, subjectId, createdAt: now, seenAt: now, expiresAt: new Date(now + life) })
  res.cookie(cookieName(deps), token, { ...cookie(deps), maxAge: life })
}
export async function endSession(deps: Deps, res: Response): Promise<void> {
  const { sessionId } = who(res)
  if (sessionId) await deps.on('sessions').deleteOne({ _id: sessionId })
  res.clearCookie(cookieName(deps), cookie(deps))
}
/** Everywhere at once. For someone who lost their access, or asked for it. */
export async function endAllSessions(deps: Deps, kind: SessionDoc['kind'], subjectId: string, session?: ClientSession): Promise<void> {
  await deps.on('sessions').deleteMany({ kind, subjectId }, { session })
}
export const cutOff = (deps: Deps, kind: SessionDoc['kind'], subjectId: string) => {
  const to = kind === 'staff' ? room.staff(subjectId) : room.citizen(subjectId)
  deps.publish(to, { type: 'access-ended' })
  deps.disconnect(to)
}

/** Whether they may, out of what their role may. An administrator also needs the power itself. */
export const may = (person: Who, capability: Capability) =>
  person.kind === 'staff' ? can(person.role, capability) && (person.role !== 'admin' || person.powers.includes(capability) || ['design.view', 'feed.view', 'map.view'].includes(capability)) : can('citizen', capability)

export function needCitizen(res: Response): CitizenWho {
  const person = who(res)
  if (person.kind === 'guest') throw refuse.signIn()
  if (person.kind !== 'citizen') throw refuse.forbidden('Staff cannot act as a citizen. Sign in with your own account.')
  return person
}
/** A citizen who may take part. Someone whose account is paused can only read. */
export async function needActive(deps: Deps, res: Response): Promise<CitizenDoc> {
  const { citizenId } = needCitizen(res)
  const citizen = await deps.on('citizens').findOne({ _id: citizenId })
  if (!citizen) throw refuse.signIn()
  if (isSuspended(citizen, deps.now())) throw refuse.forbidden('Your account is paused. You can still read everything.')
  return citizen
}
export function needStaff(res: Response, capability: Capability): StaffWho {
  const person = who(res)
  if (person.kind === 'guest') throw refuse.signIn()
  if (person.kind !== 'staff' || !may(person, capability)) throw refuse.forbidden()
  return person
}
export function needOfficial(res: Response, capability: Capability): StaffWho & { departmentId: DepartmentId } {
  const person = needStaff(res, capability)
  if (person.role !== 'official' || !person.departmentId) throw refuse.forbidden()
  return { ...person, departmentId: person.departmentId }
}
export function needAdmin(res: Response, capability: Capability): StaffWho {
  const person = needStaff(res, capability)
  if (person.role !== 'admin') throw refuse.forbidden()
  return person
}
