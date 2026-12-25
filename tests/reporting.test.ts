import { describe, expect, it } from 'vitest'
import { DEMO_CITIZEN_ID, seedCommunity } from '@/data/community'
import { categories, departments, areas } from '@/data/karachi'
import { detectionsFor, issues, sceneEvidence } from '@/data/ai/lexicon'
import { readReport, triageService, triageStages, type TriageStage } from '@/data/ai/triage'
import { areaCentres, landmarks } from '@/data/places'
import { samples } from '@/data/samples'
import { isHeld } from '@/domain/community'
import { distance, formatDistance, inKarachi, nearest } from '@/domain/geo'
import { awaitsAuthor, myReports, nextStatus, statusPath, stepsAhead, targetState } from '@/domain/report'
import {
  bodyProblem, composeReport, corrections, draftKey, furthestStep, placeAdrift, placeProblem, startChoices, SURE, titleProblem, withCategory,
  type Choices, type ReportDraft,
} from '@/domain/reporting'
import type { MediaAsset } from '@/domain/types'

const NOW = 1_800_000_000_000
const { reports } = seedCommunity(NOW)
const draftOf = (over: Partial<ReportDraft> = {}): ReportDraft => ({ media: [], body: 'The manhole cover is missing in the middle of the lane.', position: [24.9181, 67.0975], area: 'Gulshan-e-Iqbal', place: 'NIPA Chowrangi, university side', ...over })
const read = (body: string, over: Partial<ReportDraft> = {}, existing = reports) => readReport({ draft: draftOf({ body, ...over }), categories, reports: existing })
const fromSample = (id: string) => {
  const { media, body, area, place, position } = samples.find((s) => s.id === id)!
  return draftOf({ media: [{ ...media, id: 'm1' }], body, area, place, position })
}

describe('places', () => {
  it('covers every area, inside Karachi, with landmarks nearer to their own area than most', () => {
    expect(Object.keys(areaCentres).sort()).toEqual([...areas].sort())
    for (const at of [...Object.values(areaCentres), ...landmarks.map((l) => l.position), ...samples.map((s) => s.position), ...reports.map((r) => r.position)]) expect(inKarachi(at)).toBe(true)
    for (const l of landmarks) {
      expect(areas, l.name).toContain(l.area)
      expect(distance(l.position, areaCentres[l.area]!), l.name).toBeLessThan(9500)
    }
  })
  it('measures distance and finds the nearest place', () => {
    expect(distance([24.8607, 67.0011], [24.8607, 67.0111])).toBeGreaterThan(950)
    expect(distance([24.8607, 67.0011], [24.8607, 67.0111])).toBeLessThan(1050)
    expect(nearest(landmarks, [24.9177, 67.097])?.item.name).toBe('NIPA Chowrangi')
    expect(formatDistance(40)).toMatch(/m$/)
    expect(formatDistance(2400)).toMatch(/km$/)
  })
})

describe('simulated reading', () => {
  it('names the right problem for the demo reports from their words alone', () => {
    // Held reports are the ones it could not read. A moderator does that.
    const wrong = reports.filter((r) => !isHeld(r)).filter((r) => read(`${r.title}. ${r.body}`).category?.value !== r.category).map((r) => [r.id, r.category, read(`${r.title}. ${r.body}`).category?.value])
    expect(wrong).toEqual([])
  })
  it('reads every sample with confidence, and sends it to the department that owns it', () => {
    const expected: Record<string, [string, string, string]> = {
      manhole: ['road', 'high', 'English'], waste: ['waste', 'moderate', 'Roman Urdu'], sparks: ['electricity', 'critical', 'English'],
      flood: ['flooding', 'high', 'Urdu'], leak: ['water', 'moderate', 'English'], light: ['streetlight', 'high', 'Roman Urdu'],
    }
    const got = Object.fromEntries(samples.map((s) => {
      const t = readReport({ draft: fromSample(s.id), categories, reports })
      expect(t.category!.confidence, s.id).toBeGreaterThan(0.75)
      expect(t.department.value, s.id).toBe(categories.find((c) => c.id === t.category!.value)!.departmentId)
      expect(t.moderation.verdict, s.id).toBe('clear')
      expect(t.detections.m1!.length, s.id).toBeGreaterThan(0)
      return [s.id, [t.category!.value, t.severity.value, t.language]]
    }))
    expect(got).toEqual(expected)
  })
  it('explains itself with the words it used', () => {
    const t = read('There is an open manhole outside the school gate.')
    expect(t.evidence).toContain('open manhole')
    expect(t.category?.reasons.join(' ')).toContain('open manhole')
    expect(t.severity.reasons).toContain('Children pass here')
  })
  it('says when it cannot tell, instead of guessing', () => {
    const t = read('Something here is not right, please come and look.')
    expect(t.category).toBeNull()
    expect(t.moderation.verdict).toBe('review')
    expect(t.severity.confidence).toBeLessThan(0.75)
    expect(t.duplicates).toEqual([])
  })
  it('is less sure when the words point two ways', () => {
    const t = read('The signal is off and there is garbage beside it.')
    expect(t.category!.confidence).toBeLessThan(SURE)
    expect(t.category!.alternatives).toHaveLength(1)
  })
  it('writes a title a crew could use', () => {
    expect(read('Open manhole here, very dangerous.').title).toBe('Open manhole near NIPA Chowrangi')
    expect(read('Open manhole here, very dangerous.', { place: 'Behind the market' }).title).toBe('Open manhole behind the market')
    for (const s of samples) expect(titleProblem(readReport({ draft: fromSample(s.id), categories, reports }).title), s.id).toBeNull()
  })
  it('never claims to see a photo someone added', () => {
    const mine: MediaAsset = { id: 'u1', source: 'upload', kind: 'image', fileKey: 'k', alt: 'Photo 1' }
    const t = read('Please look at this, it is bad.', { media: [mine] })
    expect(t.detections).toEqual({})
    expect(t.category).toBeNull()
  })
  it('raises the alarm only when someone is in danger', () => {
    expect(read('A man is trapped under the fallen billboard.').emergency).toBe(true)
    expect(read('A wire is sparking. Nobody is hurt.').emergency).toBe(false)
    expect(read('A wire is sparking. No one was injured.').severity.reasons).not.toContain('Someone has been hurt')
  })
  it('keeps detection boxes inside the photo at every framing', () => {
    for (const scene of Object.keys(sceneEvidence) as (keyof typeof sceneEvidence)[]) {
      expect(issues.some((i) => i.id === sceneEvidence[scene].issue), scene).toBe(true)
      for (const framing of ['wide', 'close', 'left'] as const) {
        for (const { box } of detectionsFor(scene, framing)) {
          expect(Math.min(box.x, box.y), scene).toBeGreaterThanOrEqual(0)
          expect(Math.max(box.x + box.width, box.y + box.height), scene).toBeLessThanOrEqual(100.01)
        }
      }
    }
  })
  it('hands over each stage in order and stops when told to', async () => {
    const seen: TriageStage[] = []
    const stop = new AbortController()
    const run = triageService.analyse({ draft: draftOf(), categories, reports }, { signal: stop.signal, onStage: (s) => { seen.push(s); if (s === 'moderate') stop.abort() } })
    await expect(run).rejects.toBeTruthy()
    expect(seen).toEqual(triageStages.slice(0, 2))
  })
})

describe('a life in danger', () => {
  it.each([
    'Two people are trapped inside a van in the underpass, water is rising.',
    'A boy has fallen into the open drain.',
    'Roof collapsed, workers still under the bricks.',
    'Aik aadmi nalay mein gir gaya hai aur abhi andar hai.',
    'Bachay lift mein phansay hue hain.',
    'Log malbay ke neechay dabay hue hain.',
    'ایک بچہ مین ہول میں گر گیا ہے، اندر سے آواز آ رہی ہے۔',
    'لوگ چھت کے ملبے میں دبے ہوئے ہیں۔',
  ])('is critical, and offers the rescue number: %s', (body) => {
    expect(read(body)).toMatchObject({ emergency: true, severity: { value: 'critical' } })
  })
  it.each([
    'Cars and buses are stuck in traffic since morning because the signal is off.',
    'People are stuck in heavy traffic at the crossing.',
    'The wall is broken. Nobody is trapped and no one was hurt.',
    'Gaariyan phansi hui hain, signal band hai.',
    'سگنل بند ہے اور گاڑیاں پھنسی ہوئی ہیں۔',
  ])('is not seen where there is none: %s', (body) => {
    expect(read(body).emergency).toBe(false)
    expect(read(body).severity.value).not.toBe('critical')
  })
  it('is not made small by a small word', () => {
    expect(read('A small child fell in the open manhole and was hurt.').severity.value).toBe('critical')
  })
})

describe('moderation', () => {
  it('blocks private details and insults, and says which', () => {
    const phone = read('Open manhole here. Call me on 0300 1234567 for details.').moderation
    expect(phone.verdict).toBe('blocked')
    expect(phone.checks.find((c) => c.id === 'private')).toMatchObject({ ok: false, text: 'Contains a phone number' })
    expect(read('Open manhole. The idiots never fixed it.').moderation.verdict).toBe('blocked')
  })
  it('sends anything off topic to a person', () => {
    expect(read('Two bedroom flat for rent near the park, good price.').moderation.verdict).toBe('review')
  })
  it('does not mistake ordinary words for insults', () => {
    expect(read('Garbage has been here for a week, please collect it.').moderation.verdict).toBe('clear')
  })
})

describe('duplicates', () => {
  it('finds the same problem close by', () => {
    const [first] = readReport({ draft: fromSample('manhole'), categories, reports }).duplicates
    expect(first).toMatchObject({ reportId: 'KHI-2038', likely: true })
    expect(first!.metres).toBeLessThan(150)
  })
  it('does not match a pothole to a manhole, or anything far away', () => {
    expect(read('Deep pothole in the left lane.').duplicates.some((d) => d.likely)).toBe(false)
    expect(read('Open manhole in the lane.', { position: [24.7995, 67.0701] }).duplicates).toEqual([])
  })
  it('ignores reports that are already closed', () => {
    const closed = reports.map((r) => (r.id === 'KHI-2038' ? { ...r, status: 'confirmed' as const } : r))
    expect(readReport({ draft: fromSample('manhole'), categories, reports: closed }).duplicates.map((d) => d.reportId)).not.toContain('KHI-2038')
  })
})

describe('the draft', () => {
  it('asks for enough to act on, and nothing private', () => {
    expect(bodyProblem('')).toBeTruthy()
    expect(bodyProblem('Broken')).toBeTruthy()
    expect(bodyProblem('x'.repeat(501))).toBeTruthy()
    expect(bodyProblem('My number is 03001234567, call me')).toMatch(/phone number/)
    expect(bodyProblem(draftOf().body)).toBeNull()
    expect(placeProblem('  ')).toBeTruthy()
    expect(titleProblem('Hole')).toBeTruthy()
  })
  it('opens steps in order', () => {
    expect(furthestStep(draftOf({ body: '' }), false)).toBe('evidence')
    expect(furthestStep(draftOf({ position: null }), true)).toBe('location')
    expect(furthestStep(draftOf(), false)).toBe('check')
    expect(furthestStep(draftOf(), true)).toBe('preview')
  })
  it('needs a new check when the words, place or photos change', () => {
    const key = draftKey(draftOf())
    expect(draftKey(draftOf({ body: `  ${draftOf().body} ` }))).toBe(key)
    expect(draftKey(draftOf({ body: 'Something else entirely' }))).not.toBe(key)
    expect(draftKey(draftOf({ position: [24.9, 67.1] }))).not.toBe(key)
  })
  it('asks again about a landmark once the pin has moved away from it', () => {
    const named = draftOf({ position: [24.9107, 67.0971], placeAt: [24.9107, 67.0971] })
    expect(placeAdrift(named)).toBeNull()
    expect(placeAdrift({ ...named, position: [24.915, 67.1] })).toBeNull()
    const moved = { ...named, position: [24.8138, 67.03] as [number, number] }
    expect(placeAdrift(moved)).toBeGreaterThan(10_000)
    expect(furthestStep(moved, false)).toBe('location')
    expect(furthestStep({ ...moved, placeAt: moved.position }, false)).toBe('check')
  })
  it('keeps corrections when the check runs again', () => {
    const first = read('Open manhole in the lane.')
    const mine = { ...startChoices(first, categories), severity: 'critical' as const, title: 'Uncovered manhole by the bus stop' }
    expect(corrections(first, mine, categories)).toEqual(['severity'])
    const again = startChoices(read('Garbage has not been collected for a week.'), categories, { triage: first, choices: mine })
    expect(again).toMatchObject({ severity: 'critical', title: 'Uncovered manhole by the bus stop', category: 'waste', departmentId: 'sswmb' })
  })
  it('moves the department with the problem, unless someone chose it on purpose', () => {
    const start = startChoices(read('Open manhole in the lane.'), categories)
    expect(withCategory(start, 'waste', categories).departmentId).toBe('sswmb')
    expect(withCategory({ ...start, departmentId: 'traffic' }, 'waste', categories).departmentId).toBe('traffic')
    expect(withCategory(startChoices(read('Something here is not right, please look.'), categories), 'signal', categories).departmentId).toBe('traffic')
  })
  it('does not call it a correction when the department follows the problem', () => {
    const unsure = read('Something here is not right, please look.')
    const named = withCategory(startChoices(unsure, categories), 'electricity', categories)
    expect(named.departmentId).toBe('ke')
    expect(corrections(unsure, named, categories)).toEqual([])
    expect(corrections(unsure, { ...named, departmentId: 'traffic' }, categories)).toEqual(['department'])
    // Naming the problem by hand survives a second check of new words.
    expect(startChoices(read('Still not right, please come and look at this.'), categories, { triage: unsure, choices: named })).toMatchObject({ category: 'electricity', departmentId: 'ke' })
    const manhole = read('Open manhole in the lane.')
    expect(corrections(manhole, withCategory(startChoices(manhole, categories), 'waste', categories), categories)).toEqual(['category'])
  })
  it('becomes a report with its first event and a record of the AI’s answer', () => {
    const triage = read(draftOf().body)
    const report = composeReport(draftOf(), { ...(startChoices(triage, categories) as Choices), severity: 'low' }, triage, categories, DEMO_CITIZEN_ID, NOW)
    expect(report).toMatchObject({ status: 'submitted', confirmCount: 0, category: 'road', departmentId: 'kmc', severity: 'low', triage: { category: 'road', corrected: ['severity'], verdict: 'clear' } })
    expect(report.history).toHaveLength(1)
    expect(() => composeReport(draftOf({ position: null }), startChoices(triage, categories) as Choices, triage, categories, DEMO_CITIZEN_ID, NOW)).toThrow()
  })
})

describe('status and tracking', () => {
  it('walks one path from sent to confirmed', () => {
    expect(nextStatus('submitted')).toBe('under_review')
    expect(nextStatus('confirmed')).toBeUndefined()
    expect(stepsAhead('in_progress')).toEqual(['resolved', 'confirmed'])
    expect(stepsAhead('rejected')).toEqual([])
  })
  it('gives every demo report a complete history that ends where the report is', () => {
    for (const r of reports) {
      // Work a citizen sent back has been all the way to "resolved" once already.
      const sentBack = r.history.at(-1)!.by === 'citizen' && r.status === 'assigned'
      expect(r.history.map((e) => e.status), r.id).toEqual(r.status === 'rejected' ? ['submitted', 'under_review', 'rejected'] : sentBack ? [...statusPath.slice(0, statusPath.indexOf('resolved') + 1), 'assigned'] : statusPath.slice(0, statusPath.indexOf(r.status) + 1))
      expect(r.history[0]!.at, r.id).toBe(r.createdAt)
      const times = r.history.map((e) => e.at)
      expect(times, r.id).toEqual([...times].sort((a, b) => a - b))
      expect(times.at(-1)!, r.id).toBeLessThanOrEqual(NOW)
      for (const e of r.history) expect(['citizen', 'ai', 'moderator', ...departments.map((d) => d.id)], r.id).toContain(e.by)
    }
  })
  it('puts reports waiting for the person first', () => {
    const mine = myReports(reports, DEMO_CITIZEN_ID)
    expect(mine.length).toBeGreaterThan(2)
    expect(awaitsAuthor(mine[0]!)).toBe(true)
    const parts = (['open', 'waiting', 'closed'] as const).map((f) => myReports(reports, DEMO_CITIZEN_ID, f).length)
    expect(parts.reduce((a, b) => a + b)).toBe(mine.length)
  })
  it('compares a report with its target', () => {
    const base = { severity: 'critical' as const, status: 'assigned' as const, createdAt: NOW, history: [] }
    expect(targetState(base, NOW + 3_600_000)).toEqual({ kind: 'running', by: 3 * 3_600_000 })
    expect(targetState(base, NOW + 5 * 3_600_000)).toEqual({ kind: 'late', by: 3_600_000 })
    expect(targetState({ ...base, status: 'resolved', history: [{ id: 'a', status: 'resolved', at: NOW + 7000, by: 'kmc' }] }, NOW + 9000)).toEqual({ kind: 'fixed', took: 7000 })
  })
})
