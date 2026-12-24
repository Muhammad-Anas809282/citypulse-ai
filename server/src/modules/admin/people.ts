import { Router } from 'express'
import { z } from 'zod'
import { messageFor } from '@/domain/messages'
import { checkStaff, isSuspended } from '@/domain/platform'
import type { StaffDoc } from '../../core/docs'
import type { Deps } from '../../core/deps'
import { room } from '../../core/deps'
import { out } from '../../core/db'
import { refuse } from '../../core/errors'
import { onceOnly, read } from '../../core/http'
import { tell } from '../../core/notify'
import { needAdmin } from '../../core/who'
import { AccessBody, AdministratorBody, PauseBody, PowersBody } from './changes'
import { aboutCitizen, act, Note, reasonIn, tellOffice } from './common'
import { carryOut } from './proposals'

/** Decisions about staff and citizens. */

const RequestDecision = z.strictObject({ approved: z.boolean(), zoneId: z.string().max(80).optional(), note: Note.optional() })
const MessageBody = z.strictObject({ body: Note })

export const peopleRoutes = (deps: Deps) => {
  const once = onceOnly(deps)
  return Router()
    .post('/admin/staff-requests/:id/decision', async (req, res) => {
      const admin = needAdmin(res, 'people.manage')
      const { approved, zoneId, note: said } = read(RequestDecision, req.body)
      await act(deps, admin, async (step) => {
        const { session, by, later } = step
        const stored = await deps.on('staffRequests').findOne({ _id: req.params.id }, { session })
        if (!stored) throw refuse.missing('This request')
        if (stored.state !== 'open') throw refuse.conflict('Somebody has already answered this.')
        const { state: _state, ...request } = out(stored)
        const { staffNo, name, title, departmentId } = request
        const department = await deps.on('departments').findOne({ _id: departmentId }, { session })
        const roster = await deps.on('roster').find({ staffNo }, { session }).toArray()
        const holders = await deps.on('staff').find({ staffNo }, { session }).toArray()
        const failed = checkStaff(request, department ? out(department) : undefined, roster, holders).filter((c) => !c.ok)
        // Two people with one number would share a desk, so nobody can wave that through.
        if (approved && failed.some((c) => c.id === 'unused')) throw refuse.conflict('Somebody already signs in with this number.')
        const note = !approved || failed.length ? reasonIn(said) : said || undefined
        const { modifiedCount } = await deps.on('staffRequests').updateOne({ _id: stored._id, state: 'open' }, { $set: { state: 'decided', decision: { approved, by: by.name, at: deps.now(), ...(note && { note }) } } }, { session })
        if (!modifiedCount) throw refuse.conflict('Somebody has already answered this.')
        if (approved) {
          const zone = zoneId && department && (await deps.on('zones').findOne({ _id: zoneId, departmentId }, { session }))
          if (!zone) throw refuse.invalid('Choose their home office.', { zoneId: 'Choose their home office.' })
          const made: StaffDoc = { _id: `official-${staffNo.toLowerCase()}`, staffNo, name, title, role: 'official', departmentId, zoneId: zone._id, workEmail: request.email.trim().toLowerCase(), powers: [], revokedAt: null }
          await deps.on('staff').insertOne(made, { session })
          later(() => deps.publish(room.department(departmentId), { type: 'changed', what: 'directory' }))
        }
        tellOffice(step, 'platform', 'directory')
        return { entry: { area: 'people', action: approved ? 'Gave staff access' : 'Refused staff access', target: { kind: 'staff', id: staffNo, label: name }, ...(note && { note }) } }
      })
      res.json({ done: true })
    })

    .post('/admin/staff/:id/access', async (req, res) => {
      needAdmin(res, 'people.manage')
      await carryOut(deps, res, 'access', { ...read(AccessBody, req.body), staffId: req.params.id })
    })
    .put('/admin/staff/:id/powers', async (req, res) => {
      needAdmin(res, 'people.manage')
      await carryOut(deps, res, 'powers', { ...read(PowersBody, req.body), staffId: req.params.id })
    })
    .post('/admin/administrators', async (req, res) => {
      needAdmin(res, 'people.manage')
      await carryOut(deps, res, 'administrator', read(AdministratorBody, req.body))
    })

    .post('/admin/citizens/:id/suspension', async (req, res) => {
      needAdmin(res, 'people.manage')
      await carryOut(deps, res, 'pause', { ...read(PauseBody, req.body), citizenId: req.params.id })
    })
    .delete('/admin/citizens/:id/suspension', async (req, res) => {
      const admin = needAdmin(res, 'people.manage')
      await act(deps, admin, async (step) => {
        const { session, later } = step
        const citizen = await deps.on('citizens').findOne({ _id: req.params.id }, { session })
        if (!citizen) throw refuse.missing('This person')
        if (!isSuspended(citizen, deps.now())) throw refuse.conflict('This account is not paused.')
        await deps.on('citizens').updateOne({ _id: citizen._id }, { $unset: { suspension: '' } }, { session })
        await tell(deps, session, later, [citizen._id], 'account', messageFor({ type: 'restore', citizenId: citizen._id })!)
        tellOffice(step, 'platform')
        return { entry: { area: 'people', action: 'Gave an account back', target: aboutCitizen(citizen) } }
      })
      res.json({ done: true })
    })
    .post('/admin/citizens/:id/message', async (req, res) => {
      const admin = needAdmin(res, 'people.manage')
      const text = reasonIn(read(MessageBody, req.body).body, 'body')
      await once(req, res, async () => {
        await act(deps, admin, async ({ session, later }) => {
          const citizen = await deps.on('citizens').findOne({ _id: req.params.id }, { session })
          if (!citizen) throw refuse.missing('This person')
          await tell(deps, session, later, [citizen._id], 'account', messageFor({ type: 'warning', citizenId: citizen._id, body: text })!)
          return { entry: { area: 'people', action: 'Sent a message to a citizen', target: aboutCitizen(citizen), note: text } }
        })
        return { body: { done: true } }
      })
    })
    /** The name leaves only after the entry is saved. If it cannot be written down, nobody may look. */
    .post('/admin/citizens/:id/reveal', async (req, res) => {
      const admin = needAdmin(res, 'people.manage')
      const name = await act(deps, admin, async ({ session }) => {
        const citizen = await deps.on('citizens').findOne({ _id: req.params.id }, { session })
        if (!citizen) throw refuse.missing('This person')
        return { entry: { area: 'people', action: 'Opened a private profile', target: aboutCitizen(citizen) }, answer: citizen.name }
      })
      res.json({ name })
    })
}
