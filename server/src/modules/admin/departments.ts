import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import type { Officer } from '@/domain/operations'
import { departmentIdFor, departmentProblems } from '@/domain/platform'
import type { CategoryId, Department } from '@/domain/types'
import { out } from '../../core/db'
import { room, type Deps } from '../../core/deps'
import { refuse } from '../../core/errors'
import { toPoint } from '../../core/geo'
import { onceOnly, read } from '../../core/http'
import { needAdmin, type StaffWho } from '../../core/who'
import { act, tellAll, tellOffice } from './common'

/** Departments, the problems they own, and the people they send out. */

const DepartmentBody = z.strictObject({ name: z.string().trim().max(100), shortName: z.string().trim().max(40), remit: z.string().trim().max(200), takes: z.array(z.string().max(40)).max(40).default([]) })
const OfficerBody = z.strictObject({ name: z.string().trim().min(3, 'Enter their full name.').max(80), post: z.string().trim().min(3, 'Say what they do.').max(80), departmentId: z.string().max(60), zoneId: z.string().max(80), skills: z.array(z.string().max(40)).max(40) })

/** A report's history names who moved it by these words, so no department may be called one of them. */
const reserved = ['citizen', 'ai', 'moderator']
/** How many jobs a new officer carries at once. */
const CAPACITY = 3

export const departmentRoutes = (deps: Deps) => {
  const once = onceOnly(deps)

  /** Adds a department when `id` is null. */
  const save = (admin: StaffWho, id: string | null, { takes, ...form }: z.output<typeof DepartmentBody>) =>
    act(deps, admin, async (step) => {
      const { session } = step
      const all = (await deps.on('departments').find({}, { session }).toArray()).map((d): Department => out(d))
      const before = all.find((d) => d.id === id)
      if (id !== null && !before) throw refuse.missing('This department')
      const problems = departmentProblems(form, all.filter((d) => d.id !== id))
      if (Object.keys(problems).length) throw refuse.invalid('Something is missing.', problems)
      const department: Department = { id: id ?? departmentIdFor(form.shortName), ...form }
      // A department keeps its id when it is renamed, so a free name may still have a taken id.
      if (!before && (reserved.includes(department.id) || all.some((d) => d.id === department.id))) throw refuse.invalid('Something is missing.', { shortName: 'Choose another short name.' })

      const categories = await deps.on('categories').find({}, { session }).toArray()
      if (takes.some((t) => !categories.some((c) => c._id === t))) throw refuse.invalid('Choose problems from the list.', { takes: 'Choose problems from the list.' })
      const moved = categories.filter((c) => takes.includes(c._id) && c.departmentId !== department.id)
      const changes = [
        ...(before ? ([['Name', 'name'], ['Short name', 'shortName'], ['Looks after', 'remit']] as const).filter(([, k]) => before[k] !== department[k]).map(([label, k]) => ({ label, before: before[k], after: department[k] })) : []),
        ...moved.map((c) => ({ label: c.label, before: all.find((d) => d.id === c.departmentId)?.shortName ?? '', after: department.shortName })),
      ]
      if (before && !changes.length) return { entry: null, answer: department }

      const { id: _id, ...fields } = department
      if (before) await deps.on('departments').updateOne({ _id }, { $set: fields }, { session })
      else {
        await deps.on('departments').insertOne({ _id, ...fields }, { session })
        // It starts with one office for the whole city. The boundaries can be drawn later.
        const districts = await deps.on('districts').find({}, { session, projection: { _id: 1 } }).toArray()
        await deps.on('zones').insertOne({ _id: `${_id}-city`, departmentId: _id, name: `${department.shortName} Karachi`, districts: districts.map((d) => d._id) }, { session })
        await deps.on('counters').updateOne({ _id: 'zones' }, { $inc: { next: 1 } }, { session, upsert: true })
        tellAll(step, 'city')
        tellAll(step, 'platform')
      }
      if (moved.length) await deps.on('categories').updateMany({ _id: { $in: moved.map((c) => c._id) } }, { $set: { departmentId: _id } }, { session })
      tellAll(step, 'directory')
      return { entry: { area: 'departments', action: before ? 'Changed a department' : 'Added a department', target: { kind: 'department', id: _id, label: department.shortName }, ...(changes.length && { changes }) }, answer: department }
    })

  return Router()
    .post('/admin/departments', async (req, res) => {
      const admin = needAdmin(res, 'people.manage')
      const body = read(DepartmentBody, req.body)
      await once(req, res, async () => ({ status: 201, body: { department: await save(admin, null, body) } }))
    })
    .put('/admin/departments/:id', async (req, res) => {
      const admin = needAdmin(res, 'people.manage')
      res.json({ department: await save(admin, req.params.id, read(DepartmentBody, req.body)) })
    })
    .post('/admin/officers', async (req, res) => {
      const admin = needAdmin(res, 'people.manage')
      const { name, post, departmentId, zoneId, skills } = read(OfficerBody, req.body)
      await once(req, res, async () => {
        const officer = await act(deps, admin, async (step) => {
          const { session, later } = step
          const zone = await deps.on('zones').findOne({ _id: zoneId, departmentId }, { session })
          if (!zone || !(await deps.on('departments').countDocuments({ _id: departmentId }, { session, limit: 1 }))) throw refuse.invalid('Choose an office of this department.', { zoneId: 'Choose an office of this department.' })
          const trades = new Set((await deps.on('categories').find({ departmentId }, { session }).toArray()).map((c) => c._id as string))
          if (skills.some((s) => !trades.has(s))) throw refuse.invalid('Choose trades of this department.', { skills: 'Choose trades of this department.' })
          const district = await deps.on('districts').findOne({ _id: { $in: zone.districts } }, { session, projection: { label: 1 } })
          // Until their phone says where they are, they stand in the middle of their first district, or of the city.
          const made: Officer = { id: `${departmentId}-${randomUUID().slice(0, 8)}`, name, post, departmentId, zoneId, skills: [...new Set(skills)] as CategoryId[], capacity: CAPACITY, onShift: true, at: district?.label ?? [24.8934, 67.0683] }
          const { id: _id, ...fields } = made
          await deps.on('officers').insertOne({ _id, ...fields, location: toPoint(made.at) }, { session })
          later(() => deps.publish(room.department(departmentId), { type: 'changed', what: 'directory' }))
          tellOffice(step, 'directory')
          return { entry: { area: 'departments', action: 'Added a field officer', target: { kind: 'department', id: departmentId, label: name }, note: post }, answer: made }
        })
        return { status: 201, body: { officer } }
      })
    })
}
