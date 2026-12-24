import { afterEach, describe, expect, it } from 'vitest'
import { forecastRisk } from '@/data/ai/forecast'
import { readComment } from '@/data/ai/moderation'
import { readRisk } from '@/data/ai/risk'
import { DEMO_CITIZEN_ID, seedCommunity } from '@/data/community'
import { districts } from '@/data/geo/districts'
import { categories, departments, personas } from '@/data/karachi'
import { seedModelRuns } from '@/data/modelRuns'
import { admins, demoApplicant, roster, seedPlatform } from '@/data/platform'
import { messageFor } from '@/domain/messages'
import { seedSignals, zones } from '@/data/signals'
import { officials } from '@/data/staff'
import { addEntry, brokenAt, filterAudit, sealAll, workEntries, type AuditFilter } from '@/domain/audit'
import { zoneFor } from '@/domain/city'
import { modeRules } from '@/domain/commute'
import { isHeld, isOpen, isPublic } from '@/domain/community'
import { agreement, agreementByWeek, atThreshold, calibration, calibrationGap, findClusters, holdQuality, mixUps, runOf, type ModelRun } from '@/domain/intelligence'
import {
  APPEAL_DAYS, applyRules, checkStaff, defaultRules, departmentIdFor, departmentProblems, isSuspended, mailDomain, mayAppeal, openAppeals, openCases, openRequests, pointsTotal, previewRules,
  reasonProblem, refusalOf, rulesProblem, staffRequestProblems, standingOf, type PlatformRules,
} from '@/domain/platform'
import { priorityOf } from '@/domain/priority'
import { targetHours, targetText } from '@/domain/report'
import type { Flag, Report } from '@/domain/types'
import { addZone, giveDistrict, mergeZone, renameZone, zoneChanges, zoneProblems, zonesReady } from '@/domain/zones'

const NOW = new Date(2026, 11, 24, 14, 0).getTime()
const DAY = 86_400_000
const { reports, comments, citizens } = seedCommunity(NOW)
const platform = seedPlatform(NOW)
const report = (id: string, more: Partial<Report> = {}): Report => ({ ...reports.find((r) => r.id === id)!, ...more })
const rules = (change: (r: PlatformRules) => void) => {
  const copy = structuredClone(defaultRules)
  change(copy)
  return copy
}

describe('demo administration', () => {
  it('keeps the administrator the design system has shown since phase 1', () => {
    expect(admins[0]).toMatchObject({ id: personas.admin.id, name: personas.admin.name })
    expect(new Set([...admins, ...officials].map((p) => p.staffNo)).size).toBe(admins.length + officials.length)
  })
  it('points every flag, appeal and request at something that exists', () => {
    for (const f of platform.flags) expect(f.kind === 'comment' ? comments.some((c) => c.id === f.targetId) : reports.some((r) => r.id === f.targetId), f.id).toBe(true)
    for (const a of platform.appeals) {
      const r = report(a.reportId)
      expect(r.authorId, a.id).toBe(a.citizenId)
      expect(r.status).toBe('rejected')
      expect(a.at).toBeGreaterThan(refusalOf(r)!.at)
    }
    for (const r of [...platform.requests, demoApplicant]) expect(departments.some((d) => d.id === r.departmentId), r.name).toBe(true)
    expect(roster.length).toBeGreaterThan(officials.length)
  })
  it('leaves the demo citizen one appeal to make', () => {
    const mine = reports.filter((r) => mayAppeal(r, platform.appeals, DEMO_CITIZEN_ID, NOW))
    expect(mine.map((r) => r.id)).toEqual(['KHI-1996'])
  })
})

describe('who sees a report', () => {
  it('keeps unread and refused reports to their author', () => {
    const held = report('KHI-2043')
    expect([isHeld(held), isPublic(held, null), isPublic(held, 'bilal'), isPublic(held, 'quickdeals')]).toEqual([true, false, false, true])
    const refused = { ...held, status: 'rejected' as const, history: [...held.history, { id: 'x', status: 'rejected' as const, at: NOW, by: 'moderator' as const }] }
    expect([isPublic(refused, 'bilal'), isPublic(refused, 'quickdeals')]).toEqual([false, true])
    // What a department turns down stays in public view.
    expect(isPublic(report('KHI-1998'), null)).toBe(true)
  })
})

describe('moderation', () => {
  const cases = openCases(reports, comments, platform.flags)
  it('puts reports that hold up a department first, then the longest wait', () => {
    expect(cases.slice(0, 3).map((c) => [c.kind, c.report.id])).toEqual([['held', 'KHI-2042'], ['held', 'KHI-2043'], ['held', 'KHI-2044']])
    const rest = cases.slice(3).map((c) => c.at)
    expect(rest).toEqual([...rest].sort((a, b) => a - b))
  })
  it('makes one case of several flags, and drops what is already gone or decided', () => {
    const flag = (id: string, more: Partial<Flag> = {}): Flag => ({ id, kind: 'comment', targetId: 'c9', by: 'bilal', reason: 'false', at: NOW - 1000, ...more })
    const twice = openCases([], comments, [flag('a'), flag('b', { by: 'saad' })])
    expect(twice).toHaveLength(0)
    const both = openCases(reports, comments, [flag('a'), flag('b', { by: 'saad' })]).filter((c) => c.kind === 'comment')
    expect(both).toHaveLength(1)
    expect(both[0]!.flags).toHaveLength(2)
    const gone = comments.map((c) => (c.id === 'c9' ? { ...c, deleted: true } : c))
    expect(openCases(reports, gone, [flag('a')]).some((c) => c.kind === 'comment')).toBe(false)
    expect(openCases(reports, comments, [flag('a', { decision: { kept: true, by: 'Sana', at: NOW } })]).some((c) => c.kind === 'comment')).toBe(false)
  })
  it('reads comments for insults, adverts and private details, and leaves ordinary anger alone', () => {
    expect(readComment('These idiots never come.')).toMatchObject({ reason: 'insult', words: ['idiots'] })
    expect(readComment('Generators on rent, best price. Message me.')).toMatchObject({ reason: 'selling' })
    expect(readComment('Call him on 0300 1234567')).toMatchObject({ reason: 'private' })
    expect(readComment('Six days without water. This is a disgrace.')).toBeNull()
    // It would have caught the ones in the demo.
    for (const f of platform.flags.filter((x) => x.by === 'ai')) expect(readComment(comments.find((c) => c.id === f.targetId)!.body)?.reason, f.id).toBe(f.reason)
  })
  it('asks for reasons that make sense and hold nothing private', () => {
    expect([reasonProblem(''), reasonProblem('No.'), reasonProblem('x'.repeat(301)), reasonProblem('Ring 0300 1234567 please')].every(Boolean)).toBe(true)
    expect(reasonProblem('This is an advert.')).toBeNull()
  })
})

describe('appeals', () => {
  const refused = report('KHI-1996')
  it('belong to the author, once, and in time', () => {
    expect(mayAppeal(refused, [], DEMO_CITIZEN_ID, NOW)).toBe(true)
    expect(mayAppeal(refused, [], 'bilal', NOW)).toBe(false)
    expect(mayAppeal(refused, [], DEMO_CITIZEN_ID, NOW + (APPEAL_DAYS + 1) * DAY)).toBe(false)
    expect(mayAppeal(report('KHI-2040'), [], DEMO_CITIZEN_ID, NOW)).toBe(false)
    const appeal = { id: 'a', reportId: 'KHI-1996', citizenId: DEMO_CITIZEN_ID, body: 'Look again', at: NOW }
    expect(mayAppeal(refused, [appeal], DEMO_CITIZEN_ID, NOW)).toBe(false)
    // Turned down a second time, after being reopened: that is a new decision.
    const again = { ...refused, history: [...refused.history, { id: 'r2', status: 'rejected' as const, at: NOW + DAY, by: 'ke' as const }] }
    expect(mayAppeal(again, [appeal], DEMO_CITIZEN_ID, NOW + DAY)).toBe(true)
  })
  it('wait in order', () => expect(openAppeals(platform.appeals).map((a) => a.id)).toEqual(['appeal-1', 'appeal-2']))
})

describe('staff checks', () => {
  const failed = (id: string) => {
    const r = platform.requests.find((x) => x.id === id)!
    return checkStaff(r, departments.find((d) => d.id === r.departmentId), roster, officials).filter((c) => !c.ok).map((c) => c.id)
  }
  it('passes a real colleague and names what is wrong with the others', () => {
    expect(['request-1', 'request-2', 'request-3', 'request-4'].map(failed)).toEqual([[], ['email'], ['name', 'unused'], ['roster', 'name']])
    expect(openRequests(platform.requests)[0]!.id).toBe('request-4')
  })
  it('wants a complete form, and knows each department’s mail', () => {
    expect(Object.keys(staffRequestProblems({ name: '', staffNo: '12', email: 'x', title: '', departmentId: '' })).sort()).toEqual(['departmentId', 'email', 'name', 'staffNo', 'title'])
    expect(staffRequestProblems(demoApplicant)).toEqual({})
    expect(departments.map(mailDomain)).toContain('kelectric.example')
    expect(checkStaff({ ...demoApplicant, id: 'd', at: NOW }, departments[0], roster, officials).every((c) => c.ok)).toBe(true)
  })
})

describe('citizens and departments', () => {
  it('counts what one person has done', () => {
    const s = standingOf(citizens.find((c) => c.id === DEMO_CITIZEN_ID)!, { reports, comments, confirmed: ['a', 'b'] })
    expect(s).toMatchObject({ reports: 4, accepted: 3, refused: 1, confirmed: 2, removed: 0 })
  })
  it('knows when a pause is over', () => {
    const paused = (until: number | null) => ({ suspension: { until, reason: '', at: NOW } })
    expect([isSuspended(paused(NOW + 1), NOW), isSuspended(paused(NOW - 1), NOW), isSuspended(paused(null), NOW), isSuspended({}, NOW), isSuspended(null, NOW)]).toEqual([true, false, true, false, false])
  })
  it('refuses a second department with the same short name', () => {
    expect(departmentIdFor('K-Electric 2')).toBe('k-electric-2')
    expect(departmentProblems({ name: 'Karachi Parks', shortName: 'Parks', remit: 'Trees and parks' }, departments)).toEqual({})
    expect(departmentProblems({ name: 'Other', shortName: 'kmc', remit: '' }, departments)).toHaveProperty('shortName')
  })
})

describe('rules', () => {
  afterEach(() => applyRules(defaultRules))
  it('must add up, stay in order and stay sensible', () => {
    expect(pointsTotal(defaultRules.points)).toBe(100)
    expect(rulesProblem(defaultRules)).toBeNull()
    expect(rulesProblem(rules((r) => { r.points.people = 40 }))).toMatch(/124/)
    expect(rulesProblem(rules((r) => { r.targets.high = 100 }))).toMatch(/serious/)
    expect(rulesProblem(rules((r) => { r.wade.car = 90 }))).toMatch(/60 cm/)
  })
  it('change scores, targets and water limits everywhere at once', () => {
    const before = priorityOf(report('KHI-2041'), readRisk(report('KHI-2041'), []), NOW).score
    applyRules(rules((r) => { r.points.severity = 50; r.points.people = 2; r.targets.critical = 2; r.wade.car = 12 }))
    expect(priorityOf(report('KHI-2041'), readRisk(report('KHI-2041'), []), NOW).score).not.toBe(before)
    expect([targetHours.critical, targetText('critical'), modeRules.car.wadeCm]).toEqual([2, '2 hours', 12])
    applyRules(defaultRules)
    expect(priorityOf(report('KHI-2041'), readRisk(report('KHI-2041'), []), NOW).score).toBe(before)
  })
  it('are shown before they are used, and the preview changes nothing', () => {
    const signals = seedSignals(NOW)
    const risk = (r: Report) => readRisk(r, signals)
    const same = previewRules(reports, risk, defaultRules, defaultRules, NOW)
    expect(same.rows.every((r) => r.moved === 0 && r.before === r.after)).toBe(true)
    expect(same.rows).toHaveLength(reports.filter((r) => isOpen(r) && !isHeld(r)).length)
    const strict = previewRules(reports, risk, defaultRules, rules((r) => { r.points.severity = 6; r.points.people = 46; r.targets.moderate = 24; r.targets.high = 12 }), NOW)
    expect(strict.lateAfter).toBeGreaterThan(strict.lateBefore)
    expect(strict.rows.reduce((n, r) => n + r.moved, 0)).toBe(0)
    expect(strict.rows.some((r) => r.moved !== 0)).toBe(true)
    expect(targetHours.moderate).toBe(defaultRules.targets.moderate)
  })
})

describe('boundaries', () => {
  const own = zones.filter((z) => z.departmentId === 'kwsc')
  it('are whole in the demo', () => {
    for (const d of departments) expect(zonesReady(zoneProblems(zones, d.id, districts)), d.id).toBe(true)
  })
  it('move a district from one office to another, never to both', () => {
    const next = giveDistrict(zones, 'kwsc-east', 'south')
    expect(zoneFor(next, 'kwsc', 'south')?.id).toBe('kwsc-east')
    expect(zoneFor(next, 'kmc', 'south')?.id).toBe('kmc-south')
    expect(zoneProblems(next, 'kwsc', districts)).toMatchObject({ gaps: [], overlaps: [], empty: [{ id: 'kwsc-south' }] })
    expect(zones.find((z) => z.id === 'kwsc-south')!.districts).toEqual(['south'])
  })
  it('notice gaps, empty offices and names nobody could tell apart', () => {
    const gap = own.filter((z) => z.id !== 'kwsc-south')
    expect(zoneProblems(gap, 'kwsc', districts).gaps).toEqual(['south'])
    const added = addZone(own, 'kwsc', 'KWSC East')
    expect(zoneProblems(added.zones, 'kwsc', districts)).toMatchObject({ empty: [{ id: added.id }], sameName: ['KWSC East'] })
  })
  it('hand everything over when an office closes, and say what changed', () => {
    const next = mergeZone(renameZone(own, 'kwsc-east', 'KWSC East and South'), 'kwsc-south', 'kwsc-east')
    expect(zonesReady(zoneProblems(next, 'kwsc', districts))).toBe(true)
    expect(zoneChanges(own, next, districts)).toEqual([
      { label: 'Name', before: 'KWSC East', after: 'KWSC East and South' }, { label: 'KWSC East and South', before: 'East', after: 'South, East' }, { label: 'KWSC South', before: 'South', after: 'Closed' },
    ])
    expect(zoneChanges(own, own, districts)).toEqual([])
  })
})

describe('the audit log', () => {
  it('notices any change, and any missing entry', () => {
    const log = platform.audit
    expect(brokenAt(log)).toBeNull()
    expect(brokenAt(log.map((e, i) => (i === 3 ? { ...e, actor: 'Someone else' } : e)))?.id).toBe(log[3]!.id)
    expect(brokenAt(log.map((e, i) => (i === 2 ? { ...e, changes: [{ label: 'Time used', before: '14', after: '99' }] } : e)))?.id).toBe(log[2]!.id)
    expect(brokenAt(log.filter((_, i) => i !== 2))?.id).toBe(log[3]!.id)
    expect(brokenAt(addEntry(log, { id: 'n', at: NOW, actor: 'Sana', area: 'people', action: 'Signed in' }))).toBeNull()
    expect(sealAll([])).toEqual([])
  })
  it('survives being saved and read back', () => expect(brokenAt(JSON.parse(JSON.stringify(platform.audit)))).toBeNull())
  it('reads what departments did from the reports, and filters it', () => {
    const work = workEntries(reports, departments)
    expect(work.find((e) => e.target?.id === 'KHI-1998' && e.action === 'Did not accept a report')).toMatchObject({ actor: 'KMC', note: expect.stringContaining('private property') })
    expect(work.every((e) => e.at <= NOW)).toBe(true)
    const all: AuditFilter = { area: null, actor: null, days: null, words: '' }
    const list = [...platform.audit, ...work]
    expect(filterAudit(list, all, NOW)).toHaveLength(list.length)
    expect(filterAudit(list, { ...all, area: 'people' }, NOW).every((e) => e.area === 'people')).toBe(true)
    expect(filterAudit(list, { ...all, words: 'shopkeeper removed' }, NOW)).toHaveLength(1)
    expect(filterAudit(list, { ...all, days: 1 }, NOW).every((e) => NOW - e.at <= DAY)).toBe(true)
    const times = filterAudit(list, all, NOW).map((e) => e.at)
    expect(times).toEqual([...times].sort((a, b) => b - a))
  })
})

describe('the AI against people', () => {
  const run = (more: Partial<ModelRun>): ModelRun => ({ id: 'r', at: NOW - DAY, category: 'water', confidence: 0.8, severity: 'high', departmentId: 'kwsc', verdict: 'clear', final: { category: 'water', severity: 'high', departmentId: 'kwsc' }, refused: false, ...more })
  const past = seedModelRuns(NOW)
  it('counts agreement, and leaves out what was not a report at all', () => {
    const wrong = run({ category: 'flooding' })
    expect(agreement([run({}), wrong], 'category')).toBe(0.5)
    expect(agreement([run({}), wrong], 'department')).toBe(1)
    expect(agreement([run({}), run({ category: 'flooding', refused: true }), run({ category: null })], 'category')).toBe(1)
    expect(agreement([], 'severity')).toBeNull()
    expect(mixUps([run({}), wrong, wrong])).toEqual([{ said: 'flooding', meant: 'water', count: 2 }])
  })
  it('reads live reports the same way', () => {
    expect(runOf(report('KHI-2042'))).toMatchObject({ category: 'electricity', final: { category: 'water' }, verdict: 'review' })
    expect(runOf(report('KHI-2041'))).toBeNull()
  })
  it('has a past that is believable, and always the same', () => {
    expect(past).toEqual(seedModelRuns(NOW))
    expect(past.every((r) => r.at < NOW && r.confidence > 0.4 && r.confidence < 1)).toBe(true)
    const weeks = agreementByWeek(past, NOW, 12)
    expect(weeks.reduce((n, w) => n + w.count, 0)).toBe(past.length)
    expect(weeks.at(-1)!.category!).toBeGreaterThan(weeks[0]!.category!)
    // Surer should mean righter.
    const right = calibration(past).map((b) => b.right)
    expect(right).toEqual([...right].sort((a, b) => a - b))
    expect(calibrationGap(calibration(past))!).toBeLessThan(0.12)
  })
  it('shows the price of asking a person more often', () => {
    const [low, high] = [atThreshold(past, 0.5), atThreshold(past, 0.85)]
    expect(high.asked).toBeGreaterThan(low.asked)
    expect(high.caught).toBeGreaterThan(low.caught)
    expect(high.caught).toBeGreaterThan(high.asked)
    expect(holdQuality(past)).toMatchObject({ held: expect.any(Number), missed: expect.any(Number) })
  })
})

describe('patterns across the city', () => {
  const signals = seedSignals(NOW)
  it('groups open reports that lie close together, each in one group', () => {
    const clusters = findClusters(reports, NOW)
    expect(clusters.length).toBeGreaterThan(1)
    const ids = clusters.flatMap((c) => c.reports.map((r) => r.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(clusters.every((c) => c.reports.length >= 3 && c.reports.every((r) => isOpen(r) && !isHeld(r)))).toBe(true)
    expect(findClusters(reports.slice(0, 2), NOW)).toEqual([])
  })
  it('forecasts every district once, with reasons, and calms down when the city does', () => {
    const risks = forecastRisk(districts, reports, signals)
    expect(risks.map((r) => r.districtId).sort()).toEqual(districts.map((d) => d.id).sort())
    expect(risks[0]!.districtId).toBe('central')
    expect(risks.every((r) => r.score >= 0 && r.score <= 100 && (r.score === 0 || r.drivers.length > 0))).toBe(true)
    expect(forecastRisk(districts, [], []).every((r) => r.score === 0 && r.level === 'low')).toBe(true)
  })
})

describe('messages to citizens', () => {
  it('go to the right person, and only when there is something to say', () => {
    expect(messageFor({ type: 'comment', commentId: 'c27', authorId: 'quickdeals', reportId: 'KHI-2035', title: 'Signal dark', kept: false, note: 'This is an advert.' })).toMatchObject({ recipientId: 'quickdeals', body: expect.stringContaining('advert') })
    expect(messageFor({ type: 'comment', commentId: 'c27', authorId: 'quickdeals', reportId: 'KHI-2035', title: 'Signal dark', kept: true })).toBeNull()
    expect(messageFor({ type: 'rules', rules: defaultRules })).toBeNull()
    expect(messageFor({ type: 'suspension', citizenId: 'saad', until: null, reason: 'Adverts.' })).toMatchObject({ recipientId: 'saad', title: 'Your account is paused' })
    expect(categories).toHaveLength(8)
  })
})
