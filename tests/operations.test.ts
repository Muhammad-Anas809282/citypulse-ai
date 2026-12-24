import { describe, expect, it } from 'vitest'
import { checklists, mayCloseRoads, readingsFor } from '@/config/work'
import { readEvidence } from '@/data/ai/evidence'
import { readPerformance } from '@/data/ai/performance'
import { readRisk } from '@/data/ai/risk'
import { seedCommunity } from '@/data/community'
import { seedHistory } from '@/data/history'
import { categories, departments, personas } from '@/data/karachi'
import { afterPhoto } from '@/data/lifecycle'
import { seedOperations } from '@/data/operations'
import { roadBeside } from '@/data/routing/beside'
import { seedSignals, zones } from '@/data/signals'
import { officialFor, officials, seedOfficers } from '@/data/staff'
import { deadlineStep, deskAlerts, loadOf, matchOfficers, mayMove, newOrder, noteProblem, orderFor, orderIdFor, proofProblem, stageOf, targetAt, visitSlots } from '@/domain/operations'
import { figuresOf, groupFigures, hoursText, median, recordOf, returnReasons, spanOf, steps, toCsv, type JobRecord } from '@/domain/performance'
import { bandOf, byPriority, priorityOf, priorityPoints, type RiskReading } from '@/domain/priority'
import { disputeReasons, targetHours } from '@/domain/report'
import type { Report } from '@/domain/types'

const NOW = new Date(2026, 11, 24, 14, 0).getTime()
const HOUR = 3_600_000
const { reports } = seedCommunity(NOW)
const officers = seedOfficers()
const { orders } = seedOperations(reports, officers, NOW)
const report = (id: string, more: Partial<Report> = {}): Report => ({ ...reports.find((r) => r.id === id)!, ...more })
const calm: RiskReading = { danger: 0, dangerReasons: [], outlook: 0, outlookReason: null }

describe('demo staff', () => {
  it('gives every department one desk and a crew for each kind of problem it owns', () => {
    for (const d of departments) {
      const official = officialFor(d.id)
      expect(official, d.id).toBeDefined()
      expect(zones.find((z) => z.id === official.zoneId)!.departmentId).toBe(d.id)
      const crew = officers.filter((o) => o.departmentId === d.id)
      for (const c of categories.filter((x) => x.departmentId === d.id)) expect(crew.some((o) => o.onShift && o.skills.includes(c.id)), c.id).toBe(true)
      expect(crew.every((o) => zones.find((z) => z.id === o.zoneId)?.departmentId === d.id)).toBe(true)
    }
    expect(new Set(officials.map((o) => o.staffNo)).size).toBe(officials.length)
    expect(new Set(officers.map((o) => o.id)).size).toBe(officers.length)
  })
  it('keeps the demo official the design system has shown since phase 1', () => {
    expect(officials[0]).toMatchObject({ id: personas.official.id, name: personas.official.name })
  })
  it('gives each order to someone from the same department, and leaves work for every desk', () => {
    for (const order of Object.values(orders)) if (order.officerId) expect(officers.find((o) => o.id === order.officerId)!.departmentId, order.id).toBe(order.departmentId)
    for (const d of departments) expect(reports.some((r) => r.departmentId === d.id && stageOf(r, orders[r.id]) === 'new'), d.id).toBe(true)
  })
  it('has a checklist and readings for everything', () => {
    for (const c of categories) expect(new Set(checklists[c.id].map((s) => s.id)).size, c.id).toBe(4)
    for (const d of departments) expect(readingsFor(d.id).length).toBeGreaterThan(0)
    expect(mayCloseRoads).toContain('kmc')
  })
})

describe('stages', () => {
  it('follows the public status and adds what only the desk knows', () => {
    const planned = { officerId: 'x' }
    expect([stageOf(report('KHI-2026'), undefined), stageOf(report('KHI-2018'), orders['KHI-2018']), stageOf(report('KHI-2040'), planned), stageOf(report('KHI-2041'), planned), stageOf(report('KHI-2024'), planned), stageOf(report('KHI-2017'), planned), stageOf(report('KHI-2009'), planned)])
      .toEqual(['new', 'unassigned', 'planned', 'on_site', 'waiting', 'closed', 'returned'])
  })
  it('allows only sensible moves, and none once the citizen has to answer', () => {
    expect(mayMove('under_review', 'assigned') && mayMove('assigned', 'in_progress') && mayMove('in_progress', 'resolved')).toBe(true)
    expect(mayMove('under_review', 'resolved') || mayMove('assigned', 'resolved') || mayMove('assigned', 'rejected') || mayMove('resolved', 'confirmed') || mayMove('resolved', 'in_progress')).toBe(false)
  })
  it('numbers the crew’s order after the citizen’s report, and forgets it when another department takes over', () => {
    expect(orderIdFor('KHI-2041')).toBe('WO-2041')
    const order = newOrder(report('KHI-2041'), NOW)
    expect(orderFor(report('KHI-2041'), { 'KHI-2041': order })).toBe(order)
    expect(orderFor(report('KHI-2041', { departmentId: 'kmc' }), { 'KHI-2041': order })).toBeUndefined()
  })
  it('asks for words and proof', () => {
    expect([noteProblem(''), noteProblem('ok'), noteProblem('x'.repeat(301))].every(Boolean)).toBe(true)
    expect(noteProblem('Fixed and swept clean.')).toBeNull()
    expect(proofProblem([])).toMatch(/photo/)
    expect(proofProblem(report('KHI-2041').media)).toBeNull()
  })
})

describe('choosing an officer', () => {
  const kwsc = officers.filter((o) => o.departmentId === 'kwsc')
  it('puts the right trade, on shift and close by first', () => {
    const [first, ...rest] = matchOfficers(report('KHI-2041'), kwsc, () => 0)
    expect(first!.officer.id).toBe('kwsc-sajid')
    expect(first).toMatchObject({ skilled: true, free: true })
    expect(rest.at(-1)!.skilled).toBe(false)
  })
  it('passes over someone who is full or off shift', () => {
    const [first] = matchOfficers(report('KHI-2041'), kwsc, (id) => (id === 'kwsc-sajid' ? 2 : 0))
    expect(first!.officer.id).not.toBe('kwsc-sajid')
    expect(matchOfficers(report('KHI-2009'), kwsc, () => 0).find((m) => m.officer.id === 'kwsc-asghar')!.free).toBe(false)
  })
  it('counts only work still in hand', () => {
    const jobs = reports.map((r) => ({ stage: stageOf(r, orders[r.id]), order: orders[r.id] }))
    expect(loadOf('kmc-ghulam', jobs)).toBe(2)
    expect(loadOf('kmc-samina', jobs)).toBe(0)
  })
  it('offers visit times that are still ahead', () => {
    expect(visitSlots(NOW).map((s) => s.id)).toEqual(['now', 'soon', 'evening', 'tomorrow'])
    const late = visitSlots(new Date(2026, 11, 24, 17, 0).getTime())
    expect(late.map((s) => s.id)).toEqual(['now', 'soon', 'tomorrow'])
    expect(new Date(late.at(-1)!.at).getDate()).toBe(25)
  })
})

describe('priority', () => {
  it('has reasons that add up to 100 at most, and to the score', () => {
    expect(Object.values(priorityPoints).reduce((a, b) => a + b, 0)).toBe(100)
    const signals = seedSignals(NOW)
    for (const r of reports) {
      const p = priorityOf(r, readRisk(r, signals), NOW)
      expect(p.score, r.id).toBe(p.factors.reduce((n, f) => n + f.points, 0))
      expect(p.score).toBeLessThanOrEqual(100)
      expect(p.factors.every((f) => f.points <= f.most && f.why && !f.why.endsWith('.')), r.id).toBe(true)
    }
  })
  it('rises with severity, people, waiting, danger, a bad outlook and a repair that failed', () => {
    const base = report('KHI-2040')
    const score = (r: Report, risk = calm) => priorityOf(r, risk, NOW).score
    expect(score({ ...base, severity: 'critical' })).toBeGreaterThan(score(base))
    expect(score({ ...base, confirmCount: 200 })).toBeGreaterThan(score(base))
    expect(score({ ...base, createdAt: NOW - 90 * HOUR })).toBeGreaterThan(score(base))
    expect(score(base, { ...calm, danger: 1, dangerReasons: ['Live wire'] })).toBe(score(base) + priorityPoints.danger)
    expect(score(base, { ...calm, outlook: 1, outlookReason: 'Rising' })).toBe(score(base) + priorityPoints.outlook)
    expect(score({ ...base, history: [...base.history, { id: 'b', status: 'assigned', at: NOW, by: 'citizen' }] })).toBe(score(base) + priorityPoints.returned)
  })
  it('puts the flooded junction first for the water board', () => {
    const signals = seedSignals(NOW)
    const ranked = reports.filter((r) => r.departmentId === 'kwsc').map((r) => ({ report: r, priority: priorityOf(r, readRisk(r, signals), NOW) })).sort(byPriority)
    expect(ranked[0]!.report.id).toBe('KHI-2041')
    expect(ranked[0]!.priority.band).toBe('now')
  })
  it('never puts off something dangerous because it is new', () => {
    expect([0, 30, 50, 90].map((n) => bandOf(n, 'moderate'))).toEqual(['free', 'week', 'today', 'now'])
    expect([bandOf(5, 'high'), bandOf(5, 'critical')]).toEqual(['today', 'now'])
  })
  it('names the words it read, and says so', () => {
    const p = priorityOf(report('KHI-2039'), readRisk(report('KHI-2039'), []), NOW)
    expect(p.factors.find((f) => f.id === 'danger')).toMatchObject({ read: true, why: expect.stringContaining('Live electricity') })
  })
})

describe('time and alerts', () => {
  it('places each open report on the deadline line', () => {
    const at = (left: number) => report('KHI-2040', { createdAt: NOW + left * HOUR - targetHours.moderate * HOUR })
    expect([-1, 3, 20, 60, 71.9].map((h) => deadlineStep(at(h), NOW))).toEqual(['late', 'four-hours', 'day', 'three-days', 'three-days'])
    expect(targetAt(report('KHI-2041')) - report('KHI-2041').createdAt).toBe(4 * HOUR)
  })
  it('tells the desk about new work, answers and missed targets, newest first', () => {
    const own = reports.filter((r) => r.departmentId === 'kwsc')
    const alerts = deskAlerts(own, NOW)
    expect(alerts.map((a) => a.at)).toEqual([...alerts.map((a) => a.at)].sort((a, b) => b - a))
    expect(alerts.find((a) => a.kind === 'returned')).toMatchObject({ report: { id: 'KHI-2009' }, note: expect.stringContaining('came back') })
    expect(new Set(alerts.map((a) => a.id)).size).toBe(alerts.length)
  })
  it('counts a passed report as new on the day it arrives, with the reason', () => {
    const passed = report('KHI-1999', { departmentId: 'kmc', history: [...report('KHI-1999').history, { id: 'p', status: 'under_review', at: NOW - 60_000, by: 'kwsc', note: 'Road drain.', passedTo: 'kmc' }] })
    expect(deskAlerts([passed], NOW).filter((a) => a.kind === 'new')).toMatchObject([{ at: NOW - 60_000, note: 'Road drain.' }])
  })
})

describe('performance', () => {
  const past = seedHistory(zones, officers, NOW)
  const row = (more: Partial<JobRecord>): JobRecord => ({ id: 'x', departmentId: 'kwsc', zoneId: 'z', officerId: null, category: 'water', severity: 'high', receivedAt: NOW - 30 * HOUR, acceptedAt: NOW - 29 * HOUR, fixedAt: NOW - 10 * HOUR, answeredAt: null, agreed: null, ...more })
  it('finds the middle', () => expect([median([]), median([3]), median([9, 1, 5]), median([1, 2, 3, 10])]).toEqual([null, 3, 5, 2.5]))
  it('counts each thing in the period when it happened', () => {
    const f = figuresOf([row({}), row({ fixedAt: NOW - 2 * HOUR, answeredAt: NOW - HOUR, agreed: true }), row({ fixedAt: null, answeredAt: NOW - HOUR, agreed: false }), row({ receivedAt: NOW - 400 * HOUR, fixedAt: NOW - 390 * HOUR })], spanOf(NOW, 7))
    expect(f).toEqual({ received: 3, fixed: 2, acceptHours: expect.any(Number), fixHours: 24, onTarget: 0.5, agreed: 0.5, returned: 1 })
    expect(figuresOf([], spanOf(NOW, 7))).toEqual({ received: 0, fixed: 0, acceptHours: null, fixHours: null, onTarget: null, agreed: null, returned: 0 })
  })
  it('reads a live report the same way as a past one', () => {
    expect(recordOf(report('KHI-2017'), orders['KHI-2017'], 'z', disputeReasons)).toMatchObject({ agreed: true, officerId: 'kmc-samina', fixedAt: expect.any(Number) })
    expect(recordOf(report('KHI-2009'), orders['KHI-2009'], 'z', disputeReasons)).toMatchObject({ agreed: false, fixedAt: null, reason: 'It was fixed, then came back' })
    expect(recordOf(report('KHI-2026'), undefined, 'z', disputeReasons)).toMatchObject({ acceptedAt: null, fixedAt: null, agreed: null })
  })
  it('has a past for every department, always the same', () => {
    expect(past).toEqual(seedHistory(zones, officers, NOW))
    for (const d of departments) {
      const own = past.filter((r) => r.departmentId === d.id)
      expect(own.length, d.id).toBeGreaterThan(80)
      const inOrder = (r: JobRecord) => [r.receivedAt, r.acceptedAt, r.fixedAt, r.answeredAt].filter((t) => t !== null).every((t, i, all) => t < NOW && (i === 0 || t >= all[i - 1]!))
      expect(own.every(inOrder)).toBe(true)
      // Only the newest jobs may still be open.
      expect(own.filter((r) => r.fixedAt === null).length / own.length).toBeLessThan(0.12)
      expect(own.every((r) => r.fixedAt !== null || r.agreed === null)).toBe(true)
      expect(own.every((r) => zones.find((z) => z.id === r.zoneId)!.departmentId === d.id && officers.find((o) => o.id === r.officerId)!.departmentId === d.id)).toBe(true)
    }
  })
  it('splits into groups and weeks without losing anything', () => {
    const own = past.filter((r) => r.departmentId === 'kwsc')
    const span = spanOf(NOW, 28)
    const total = figuresOf(own, span).fixed
    const ids = zones.filter((z) => z.departmentId === 'kwsc').map((z) => z.id)
    expect(groupFigures(own, ids, (r) => r.zoneId, span).reduce((n, g) => n + g.fixed, 0)).toBe(total)
    expect(steps(own, NOW, 4, 7).reduce((n, s) => n + s.fixed, 0)).toBe(total)
    expect(returnReasons(own, span, disputeReasons).reduce((n, r) => n + r.count, 0)).toBe(figuresOf(own, span).returned)
  })
  it('writes hours the way people say them', () => expect([null, 0.5, 6.25, 30, 60].map(hoursText)).toEqual(['None yet', '30 min', '6.3 h', '30 h', '2.5 days']))
  it('makes a file a spreadsheet can open safely', () => {
    expect(toCsv([['Zone', 1.239, null], ['a "b", c', '=SUM(A1)', '-2']])).toBe('Zone,1.24,\r\n"a ""b"", c",\'=SUM(A1),\'-2')
  })
  it('only says what the figures show', () => {
    const own = past.filter((r) => r.departmentId === 'kwsc')
    const found = readPerformance(own, spanOf(NOW, 28), spanOf(NOW, 28, 1), zones.filter((z) => z.departmentId === 'kwsc'))
    expect(found.find((f) => f.id === 'zone')!.title).toBe('KWSC Central needs help')
    expect(readPerformance([], spanOf(NOW, 28), spanOf(NOW, 28, 1), [])).toEqual([])
  })
})

describe('proof and roads', () => {
  it('compares demo photos, and never claims to read a real one', () => {
    const r = report('KHI-2040')
    const after = afterPhoto(r.media, 'p')!
    expect(readEvidence(r, after)!.verdict).toBe('match')
    expect(readEvidence(r, r.media)!.verdict).toBe('doubt')
    expect(readEvidence(r, afterPhoto(report('KHI-2039').media, 'q')!)!.verdict).toBe('doubt')
    expect(readEvidence(r, [{ id: 'u', source: 'upload', kind: 'image', fileKey: 'k', alt: 'Photo' }])).toMatchObject({ verdict: 'person', confidence: null })
    expect(readEvidence(r, [])).toBeNull()
  })
  it('finds the main road beside a report, and nothing for a back lane', () => {
    expect(roadBeside(report('KHI-2040').position)!.name).toBe('Rashid Minhas Road')
    expect(roadBeside(report('KHI-2034').position)).toBeNull()
  })
})
