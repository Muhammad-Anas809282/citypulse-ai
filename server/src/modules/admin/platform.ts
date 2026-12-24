import { Router } from 'express'
import { z } from 'zod'
import type { AuditEntry } from '@/domain/audit'
import type { DistrictId, Zone } from '@/domain/city'
import { ANNOUNCEMENT_MAX, journeyDayOptions, reasonProblem, staffHourOptions, type PlatformSettings } from '@/domain/platform'
import { zoneChanges, zoneProblems, zonesReady } from '@/domain/zones'
import { out } from '../../core/db'
import type { Deps } from '../../core/deps'
import { refuse } from '../../core/errors'
import { read } from '../../core/http'
import { needAdmin } from '../../core/who'
import { platformAt, RulesBody, savePlatform } from './changes'
import { act, tellAll } from './common'
import { carryOut } from './proposals'

/** The rules, the settings and the boundaries. */

const SettingsBody = z.strictObject({
  version: z.number().int(),
  announcement: z.strictObject({ title: z.string().trim().min(3, 'Give it a short title.').max(61), body: z.string().trim().max(1000), tone: z.enum(['info', 'warning']) }).nullable().optional(),
  signUps: z.boolean().optional(),
  newReports: z.boolean().optional(),
  alerts: z.strictObject({ status: z.boolean(), area: z.boolean(), commute: z.boolean() }).optional(),
  sure: z.number().min(0).max(1).optional(),
  readComments: z.boolean().optional(),
  staffHours: z.number().refine((h) => staffHourOptions.includes(h), 'Choose one of the lengths on the list.').optional(),
  journeyDays: z.number().refine((d) => journeyDayOptions.includes(d), 'Choose one of the lengths on the list.').optional(),
})
const ZonesBody = z.strictObject({
  version: z.number().int(),
  zones: z.array(z.strictObject({ id: z.string().regex(/^[a-z0-9-]{2,80}$/), departmentId: z.string().max(60), name: z.string().trim().max(60), districts: z.array(z.string().max(20)).max(50) })).max(500),
  /** Where the officers of a closed office go. Without it, to the office that took over its first district. */
  moves: z.record(z.string().max(80), z.string().max(80)).default({}),
})

const onOff = (on: boolean) => (on ? 'On' : 'Off')
const said = (a: PlatformSettings['announcement'], whole: boolean) => (!a ? '' : whole ? `${a.title} ${a.body}` : a.title)
/** What is different, in the words of the settings screen. */
export function settingChanges(a: PlatformSettings, b: PlatformSettings): NonNullable<AuditEntry['changes']> {
  const rows: [string, string, string][] = [
    ['Announcement', said(a.announcement, true), said(b.announcement, true)],
    ['New accounts', onOff(a.signUps), onOff(b.signUps)],
    ['New reports', onOff(a.newReports), onOff(b.newReports)],
    ['Progress alerts', onOff(a.alerts.status), onOff(b.alerts.status)],
    ['Area alerts', onOff(a.alerts.area), onOff(b.alerts.area)],
    ['Commute alerts', onOff(a.alerts.commute), onOff(b.alerts.commute)],
    ['AI reads comments', onOff(a.readComments), onOff(b.readComments)],
    ['AI asks a person below', `${Math.round(a.sure * 100)}%`, `${Math.round(b.sure * 100)}%`],
    ['Staff session', `${a.staffHours} hours`, `${b.staffHours} hours`],
    ['Journey history', `${a.journeyDays} days`, `${b.journeyDays} days`],
  ]
  const changes = rows.filter(([, before, after]) => before !== after).map(([label, before, after]) => ({ label, before, after }))
  // Only the look of an announcement can change without its words.
  return !changes.length && a.announcement?.tone !== b.announcement?.tone ? [{ label: 'Announcement', before: a.announcement?.tone ?? '', after: b.announcement?.tone ?? '' }] : changes
}

export const platformRoutes = (deps: Deps) =>
  Router()
    .put('/admin/rules', async (req, res) => {
      needAdmin(res, 'platform.configure')
      await carryOut(deps, res, 'rules', read(RulesBody, req.body))
    })

    .patch('/admin/settings', async (req, res) => {
      const admin = needAdmin(res, 'platform.configure')
      const { version, ...change } = read(SettingsBody, req.body)
      const problem = change.announcement && reasonProblem(change.announcement.body, ANNOUNCEMENT_MAX)
      if (problem) throw refuse.invalid(problem, { 'announcement.body': problem })
      const saved = await act(deps, admin, async (step) => {
        const now = await platformAt(step, version)
        const settings: PlatformSettings = { ...now.settings, ...Object.fromEntries(Object.entries(change).filter(([, v]) => v !== undefined)) }
        const changes = settingChanges(now.settings, settings)
        if (!changes.length) return { entry: null, answer: { version, settings } }
        await savePlatform(step, now, { settings })
        tellAll(step, 'platform')
        return { entry: { area: 'platform', action: 'Changed a setting', target: { kind: 'settings', id: 'settings', label: 'Settings' }, changes }, answer: { version: version + 1, settings } }
      })
      res.json(saved)
    })

    .put('/admin/zones', async (req, res) => {
      const admin = needAdmin(res, 'platform.configure')
      const { version, zones: sent, moves } = read(ZonesBody, req.body)
      const next = await act(deps, admin, async (step) => {
        const { session } = step
        const now = (await deps.on('counters').findOne({ _id: 'zones' }, { session }))?.next ?? 0
        if (now !== version) throw refuse.conflict('Somebody else changed the boundaries. Open this again to see them.')
        const before = (await deps.on('zones').find({}, { session }).toArray()).map((z): Zone => out(z))
        const districts = (await deps.on('districts').find({}, { session, projection: { name: 1 } }).toArray()).map((d) => ({ id: d._id, name: d.name }))
        const departments = await deps.on('departments').find({}, { session }).toArray()
        const after = sent.map((z): Zone => ({ ...z, districts: [...new Set(z.districts)] as DistrictId[] }))

        const wrong = (message: string) => refuse.invalid(message, { zones: message })
        if (new Set(after.map((z) => z.id)).size !== after.length) throw wrong('Two offices have the same number.')
        if (after.some((z) => !departments.some((d) => d._id === z.departmentId) || z.districts.some((id) => !districts.some((d) => d.id === id)))) throw wrong('An office belongs to a department or a district that is not here.')
        if (after.some((z) => before.some((b) => b.id === z.id && b.departmentId !== z.departmentId))) throw wrong('An office cannot move to another department.')
        for (const { _id, shortName } of departments) {
          const problems = zoneProblems(after, _id, districts)
          if (!zonesReady(problems)) throw wrong(`${shortName}: ${problems.gaps.length ? 'some districts have no office' : problems.overlaps.length ? 'some districts have two offices' : problems.empty.length ? 'an office has no district' : 'two offices have the same name, or one has none'}.`)
        }
        const changes = zoneChanges(before, after, districts)
        if (!changes.length) return { entry: null, answer: version }

        const closed = before.filter((b) => !after.some((z) => z.id === b.id))
        for (const office of closed) {
          let to = moves[office.id]
          // The office it was joined to may have been closed in the same drawing.
          for (let i = 0; to && moves[to] && i < closed.length; i++) to = moves[to]
          const own = after.filter((z) => z.departmentId === office.departmentId)
          const home = to ? own.find((z) => z.id === to) : (own.find((z) => z.districts.includes(office.districts[0]!)) ?? own[0])
          if (!home) throw wrong(`Say where the officers of ${office.name} go.`)
          await deps.on('officers').updateMany({ zoneId: office.id }, { $set: { zoneId: home.id } }, { session })
          await deps.on('staff').updateMany({ zoneId: office.id }, { $set: { zoneId: home.id } }, { session })
        }
        if (closed.length) await deps.on('zones').deleteMany({ _id: { $in: closed.map((z) => z.id) } }, { session })
        for (const { id, ...zone } of after) await deps.on('zones').replaceOne({ _id: id }, zone, { session, upsert: true })
        await deps.on('counters').updateOne({ _id: 'zones' }, { $inc: { next: 1 } }, { session, upsert: true })

        const touched = departments.filter((d) => zoneChanges(before.filter((z) => z.departmentId === d._id), after.filter((z) => z.departmentId === d._id), districts).length)
        tellAll(step, 'city')
        // The boundaries also travel with the rules, for screens that never opened the map.
        tellAll(step, 'platform')
        return { entry: { area: 'platform', action: 'Redrew the boundaries', target: { kind: 'zones', id: touched.map((d) => d._id).join(','), label: touched.map((d) => d.shortName).join(', ') }, changes }, answer: version + 1 }
      })
      res.json({ version: next })
    })
