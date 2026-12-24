import { randomUUID } from 'node:crypto'
import { Router, type Response } from 'express'
import { z } from 'zod'
import { nameProblem, newCitizen } from '@/domain/community'
import type { AppNotification } from '@/domain/types'
import { record } from '../core/audit'
import { hashOf, lock, unlock } from '../core/crypto'
import { isTaken, out } from '../core/db'
import type { Deps } from '../core/deps'
import type { CitizenDoc, StaffDoc } from '../core/docs'
import { refuse, Refusal } from '../core/errors'
import { read, visitorOf } from '../core/http'
import { spend } from '../core/limits'
import { currentPlatform } from '../core/platform'
import { cutOff, endAllSessions, endSession, startSession, who } from '../core/who'
import { extendPass, givePass, makeCode, readPass, spendPass, subjectOf, tryPass, useCode, wrongFor } from './auth/codes'
import { newSecret, stepOf, totpLink } from './auth/totp'

const Email = z.string().trim().toLowerCase().max(254).pipe(z.email({ error: 'Enter an email address, such as name@example.com.' }))
const Code = z.string().trim().regex(/^\d{6}$/, 'Enter all 6 digits.')
const StaffNo = z.string().trim().toUpperCase().regex(/^[A-Z]{2,6}-\d{4}$/, 'Enter the number on your staff card, such as KWSC-1042.')
const Sealed = z.string().min(1).max(2000)

/** "k•••••@kwsc.example": enough to know which inbox to open, and no more. */
export const maskOf = (email: string) => email.replace(/^(.)[^@]*/, '$1•••••')

/** B4. Signing in and out, for citizens and staff. */
export const authRoutes = (deps: Deps) => {
  const { APP_SECRET, CODES, NODE_ENV } = deps.config
  /** Settings refuse this in production already. Asked again here, because one slip would let anyone in as anyone. */
  const onScreen = CODES === 'screen' && NODE_ENV !== 'production'

  /** Sends a code, or hands it over on a developer's machine. */
  async function deliver(to: string, code: string): Promise<{ demoCode?: string }> {
    if (onScreen) return { demoCode: code }
    try {
      await deps.mail.send(to, 'Your CityPulse AI code', `Your code is ${code}. It works for 5 minutes.\n\nNobody from CityPulse AI will ever ask you for it. If you did not ask to sign in, you can ignore this message.`)
    } catch (error) {
      deps.log({ level: 'error', message: 'A code could not be sent', error: String(error) })
      throw refuse.notReady('We could not send a code just now. Try again in a moment.')
    }
    return {}
  }

  const staffBy = async (staffId: string) => {
    const person = await deps.on('staff').findOne({ _id: staffId })
    if (!person || person.revokedAt) throw revoked()
    return person
  }
  const revoked = () => new Refusal(403, 'revoked', 'Access for this staff number was taken away. Speak to your administrator.')
  const log = (person: Pick<StaffDoc, '_id' | 'name' | 'staffNo'>, action: string) =>
    deps.together((session) => record(deps, session, { id: person._id, name: person.name }, { area: 'people', action, target: { kind: 'staff', id: person.staffNo, label: person.name } }))
  /** The log first: nobody sits down at a desk without a line that says so. */
  async function admit(res: Response, person: StaffDoc) {
    await noteLeaving(res)
    await log(person, 'Signed in')
    await startSession(deps, res, 'staff', person._id)
    return person.role === 'admin' ? { adminId: person._id } : { officialId: person._id }
  }

  return Router()
    /* ---------- Citizens ---------- */

    .post('/auth/codes', async (req, res) => {
      const { email } = read(z.strictObject({ email: Email }), req.body)
      await spend(deps, 'codePerNetwork', visitorOf(req, deps))
      const subject = subjectOf(deps, 'citizen', email)
      await spend(deps, 'codePerPerson', subject)
      // Nothing here looks whether the address is known, so the answer cannot tell anyone.
      res.json(await deliver(email, await makeCode(deps, subject)))
    })
    .post('/auth/verify', async (req, res) => {
      const { email, code } = read(z.strictObject({ email: Email, code: Code }), req.body)
      await spend(deps, 'verifyPerNetwork', visitorOf(req, deps))
      await useCode(deps, subjectOf(deps, 'citizen', email), code)
      const known = await deps.on('identities').findOne({ kind: 'email', valueHash: hashOf(APP_SECRET, 'contact', email) })
      if (!known) return void res.json({ accountId: null, proof: await givePass(deps, { for: 'join', email }) })
      await noteLeaving(res)
      await startSession(deps, res, 'citizen', known.citizenId)
      res.json({ accountId: known.citizenId })
    })
    .post('/auth/register', async (req, res) => {
      const { proof, name } = read(z.strictObject({ proof: Sealed, name: z.string().trim().max(200) }), req.body)
      const problem = nameProblem(name)
      if (problem) throw refuse.invalid(problem, { name: problem })
      const pass = readPass(deps, proof, 'join')
      const { settings } = await currentPlatform(deps)
      if (!settings.signUps) throw refuse.forbidden('New accounts are switched off for now. People who already have one can sign in.')
      const now = deps.now()
      const citizen: CitizenDoc = { _id: randomUUID(), ...newCitizen(name, now) }
      const welcome: Omit<AppNotification, 'id'> & { _id: string } = {
        _id: randomUUID(), recipientId: citizen._id, kind: 'milestone', title: 'Welcome to CityPulse AI',
        body: 'Confirm a report near you. Every confirmation moves it up the department’s list.', createdAt: now, read: false,
      }
      try {
        await deps.together(async (session) => {
          await spendPass(deps, pass, session)
          await deps.on('identities').insertOne({ _id: randomUUID(), citizenId: citizen._id, kind: 'email', valueHash: hashOf(APP_SECRET, 'contact', pass.email), value: lock(APP_SECRET, 'contact', pass.email), at: now }, { session })
          await deps.on('citizens').insertOne(citizen, { session })
          await deps.on('notifications').insertOne(welcome, { session })
        })
      } catch (error) {
        throw isTaken(error) ? refuse.conflict('This address has an account already. Sign in with a new code.') : error
      }
      await noteLeaving(res)
      await startSession(deps, res, 'citizen', citizen._id)
      res.status(201).json({ citizen: out(citizen), notifications: [out(welcome)] })
    })

    /* ---------- Staff ---------- */

    .post('/auth/staff/codes', async (req, res) => {
      const { staffNo } = read(z.strictObject({ staffNo: StaffNo }), req.body)
      await spend(deps, 'codePerNetwork', visitorOf(req, deps))
      const person = await deps.on('staff').findOne({ staffNo })
      if (!person) throw new Refusal(404, 'unknown_staff', 'We do not know that staff number. You can ask for access below.')
      if (person.revokedAt) throw revoked()
      const subject = subjectOf(deps, 'staff', person._id)
      await spend(deps, 'codePerPerson', subject)
      res.json({ ...(await deliver(person.workEmail, await makeCode(deps, subject))), sentTo: maskOf(person.workEmail) })
    })
    .post('/auth/staff/verify', async (req, res) => {
      const { staffNo, code } = read(z.strictObject({ staffNo: StaffNo, code: Code }), req.body)
      await spend(deps, 'verifyPerNetwork', visitorOf(req, deps))
      const known = await deps.on('staff').findOne({ staffNo })
      if (!known) throw wrongFor(0)
      await useCode(deps, subjectOf(deps, 'staff', known._id), code)
      // Read again: access may have been taken away between the code and now.
      const person = await staffBy(known._id)
      // An administrator can do harm with one stolen inbox, so they also show their phone. Local work goes without.
      if (person.role === 'admin' && !onScreen) return void res.json(person.totp ? { next: 'totp', pass: await givePass(deps, { for: 'totp', staffId: person._id }) } : { next: 'enrol', pass: await givePass(deps, { for: 'enrol', staffId: person._id }) })
      res.json(await admit(res, person))
    })
    .post('/auth/staff/totp', async (req, res) => {
      const body = read(z.strictObject({ pass: Sealed, code: Code }), req.body)
      await spend(deps, 'verifyPerNetwork', visitorOf(req, deps))
      const pass = readPass(deps, body.pass, 'totp')
      const person = await staffBy(pass.staffId)
      const left = await tryPass(deps, pass)
      const step = person.totp ? stepOf(unlock(APP_SECRET, 'totp', person.totp), body.code, deps.now()) : null
      if (step === null) throw wrongFor(left)
      await useStep(person._id, step)
      await spendPass(deps, pass)
      res.json(await admit(res, person))
    })
    .post('/auth/staff/totp/start', async (req, res) => {
      const pass = readPass(deps, read(z.strictObject({ pass: Sealed }), req.body).pass, 'enrol')
      const { staffNo, totp } = await staffBy(pass.staffId)
      if (totp) throw refuse.conflict('An authenticator app is set up already. Sign in again to use it.')
      const secret = newSecret()
      res.json({ secret, link: totpLink(secret, staffNo), pass: extendPass(deps, pass, { secret }) })
    })
    .post('/auth/staff/totp/confirm', async (req, res) => {
      const body = read(z.strictObject({ pass: Sealed, code: Code }), req.body)
      await spend(deps, 'verifyPerNetwork', visitorOf(req, deps))
      const pass = readPass(deps, body.pass, 'enrol')
      const { secret } = pass
      const person = await staffBy(pass.staffId)
      const left = await tryPass(deps, pass)
      const step = secret ? stepOf(secret, body.code, deps.now()) : null
      if (!secret || step === null) throw wrongFor(left)
      await useStep(person._id, step)
      await deps.together(async (session) => {
        await spendPass(deps, pass, session)
        // Only while there is none, so nobody can replace the app of an administrator who has one.
        const { modifiedCount } = await deps.on('staff').updateOne({ _id: person._id, revokedAt: null, totp: { $exists: false } }, { $set: { totp: lock(APP_SECRET, 'totp', secret) } }, { session })
        if (!modifiedCount) throw refuse.conflict()
        await record(deps, session, { id: person._id, name: person.name }, { area: 'people', action: 'Set up an authenticator app', target: { kind: 'staff', id: person.staffNo, label: person.name } })
      })
      res.json(await admit(res, person))
    })

    /* ---------- Everyone ---------- */

    /** Who this browser is, in the words of the website's session store. */
    .get('/auth/me', async (_req, res) => {
      const person = who(res)
      const nobody = { role: 'citizen', accountId: null, officialId: null, adminId: null, staffSince: 0 }
      if (person.kind === 'guest') return void res.json(nobody)
      if (person.kind === 'citizen') return void res.json({ ...nobody, accountId: person.citizenId })
      const session = await deps.on('sessions').findOne({ _id: person.sessionId })
      res.json({ ...nobody, role: person.role, [person.role === 'admin' ? 'adminId' : 'officialId']: person.staffId, staffSince: session?.createdAt ?? 0 })
    })
    .post('/auth/sign-out', async (_req, res) => {
      await noteLeaving(res)
      await endSession(deps, res)
      res.status(204).end()
    })
    .post('/auth/sign-out-everywhere', async (_req, res) => {
      const person = who(res)
      if (person.kind === 'guest') throw refuse.signIn()
      const id = person.kind === 'citizen' ? person.citizenId : person.staffId
      await noteLeaving(res)
      await endAllSessions(deps, person.kind, id)
      await endSession(deps, res)
      cutOff(deps, person.kind, id)
      res.status(204).end()
    })

  /** One browser has one person at a time, so staff also leave when someone else signs in after them. */
  async function noteLeaving(res: Response) {
    const person = who(res)
    if (person.kind !== 'staff') return
    const staff = await deps.on('staff').findOne({ _id: person.staffId })
    if (staff) await log(staff, 'Signed out')
  }
  /** An authenticator code works once, even while it is still on the phone's screen. */
  async function useStep(staffId: string, step: number) {
    try {
      await deps.on('codes').insertOne({ _id: `step-${staffId}-${step}`, codeHash: '', left: 0, expiresAt: new Date(deps.now() + 3 * 60_000) })
    } catch (error) {
      throw isTaken(error) ? new Refusal(400, 'wrong_code', 'That code was used already. Wait for the next one.', { left: '1' }) : error
    }
  }
}
