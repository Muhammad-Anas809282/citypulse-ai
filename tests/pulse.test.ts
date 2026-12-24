import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { insightService, readCity } from '@/data/ai/insights'
import { seedCommunity } from '@/data/community'
import { districts } from '@/data/geo/districts'
import { departments } from '@/data/karachi'
import { seedPulseHistory, seedSignals } from '@/data/signals'
import { allLayers } from '@/domain/explorer'
import { cityPulse, pulseBand, pulseOf, pulseTrend } from '@/domain/pulse'
import type { Report } from '@/domain/types'

const NOW = 1_800_000_000_000
const { reports } = seedCommunity(NOW)
const signals = seedSignals(NOW)
const pulse = cityPulse(reports, signals, districts, NOW)
const close = (r: Report): Report => ({ ...r, status: 'confirmed', history: [...r.history, { ...r.history.at(-1)!, status: 'confirmed', at: NOW - 1000 }] })

describe('City Pulse Score', () => {
  it('is 100 when nothing is wrong, and says how it got there', () => {
    expect(pulseOf([], [], NOW)).toEqual({ score: 100, parts: ['problems', 'late', 'conditions', 'repairs'].map((id) => ({ id, points: expect.closeTo(0), count: 0 })) })
    for (const p of Object.values(pulse.districts)) expect(p.score).toBe(Math.min(100, Math.max(0, 100 + p.parts.reduce((n, part) => n + part.points, 0))))
  })
  it('averages the districts for the city', () => {
    const scores = districts.map((d) => pulse.districts[d.id].score)
    expect(pulse.score).toBe(Math.round(scores.reduce((a, b) => a + b, 0) / scores.length))
    expect(new Set(scores.map((s) => pulseBand(s).label)).size).toBeGreaterThan(1)
  })
  it('counts every report once', () => {
    const open = reports.filter((r) => !['resolved', 'confirmed', 'rejected'].includes(r.status)).length
    expect(pulse.parts.find((p) => p.id === 'problems')!.count).toBe(open)
  })
  it('rises when a serious problem is repaired, and falls when one is reported', () => {
    const repaired = cityPulse(reports.map((r) => (r.id === 'KHI-2041' ? close(r) : r)), signals, districts, NOW)
    expect(repaired.districts.central.score).toBeGreaterThan(pulse.districts.central.score)
    const extra: Report = { ...reports.find((r) => r.id === 'KHI-2041')!, id: 'KHI-9999', position: [24.8975, 67.199], createdAt: NOW, status: 'submitted' }
    expect(cityPulse([...reports, extra], signals, districts, NOW).districts.malir.score).toBeLessThan(pulse.districts.malir.score)
  })
  it('never lets one cause empty the score', () => {
    const flood = Array.from({ length: 60 }, (_, i) => ({ ...reports.find((r) => r.severity === 'critical')!, id: `X-${i}`, createdAt: NOW, status: 'submitted' as const }))
    expect(pulseOf(flood, [], NOW).score).toBe(55)
  })
  it('names each band', () => {
    expect([100, 80, 79, 60, 59, 40, 39, 0].map((s) => pulseBand(s).label)).toEqual(['Good', 'Good', 'Steady', 'Steady', 'Strained', 'Strained', 'In trouble', 'In trouble'])
  })
  it('ends the trend with the live score, oldest day first', () => {
    const history = seedPulseHistory(NOW)
    for (const id of [undefined, 'east'] as const) {
      const trend = pulseTrend(history, pulse, NOW, id)
      expect(trend).toHaveLength(history.length + 1)
      expect(trend.at(-1)).toEqual({ at: NOW, score: id ? pulse.districts[id].score : pulse.score })
      expect(trend.map((p) => p.at)).toEqual(trend.map((p) => p.at).sort((a, b) => a - b))
      expect(trend.every((p) => p.score >= 0 && p.score <= 100)).toBe(true)
    }
  })
})

describe('simulated city insights', () => {
  const input = { reports, signals, districts, departments, now: NOW }
  const insights = readCity(input, 9)
  it('finds each kind of pattern in the demo city, and shows the four strongest', () => {
    expect(insights.map((i) => i.id.split('-')[0]).sort()).toEqual(['choke', 'dark', 'drain', 'late', 'rising'])
    expect(readCity(input)).toEqual(insights.slice(0, 4))
  })
  it('can always show its evidence', () => {
    for (const i of insights) {
      expect(i.reportIds.length + i.signalIds.length, i.id).toBeGreaterThan(0)
      for (const id of i.reportIds) expect(reports.some((r) => r.id === id), id).toBe(true)
      for (const id of i.signalIds) expect(signals.some((s) => s.id === id), id).toBe(true)
      expect(i.show.points.length, i.id).toBeGreaterThan(0)
      expect(i.show.layers.every((l) => allLayers.includes(l)), i.id).toBe(true)
      expect(i.confidence).toBeGreaterThan(0.5)
      expect(i.confidence).toBeLessThan(1)
      expect(`${i.title} ${i.body}`).not.toMatch(/undefined|NaN|—/)
    }
  })
  it('changes its mind when the city changes, and stays quiet when all is well', () => {
    expect(readCity({ ...input, reports: [], signals: [] })).toEqual([])
    const kwscDone = reports.map((r) => (r.departmentId === 'kwsc' ? close(r) : r))
    expect(readCity({ ...input, reports: kwscDone }, 9).map((i) => i.id)).not.toContain('late-kwsc')
  })
  it('answers through the service a real model will replace', async () => {
    vi.useFakeTimers()
    const answer = insightService.read(input)
    await vi.runAllTimersAsync()
    expect(await answer).toEqual(readCity(input))
    vi.useRealTimers()
  })
})

describe('a damaged saved session', () => {
  const memory = new Map<string, string>()
  beforeEach(() => {
    vi.resetModules()
    memory.clear()
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) } })
  })
  afterEach(() => vi.unstubAllGlobals())
  const open = async (state: unknown) => {
    memory.set('citypulse.session', JSON.stringify({ state, version: 0 }))
    return (await import('@/store/session')).useSession.getState()
  }
  it('opens as a citizen when the saved role is unknown, and keeps the account', async () => {
    expect(await open({ role: 'mayor', accountId: 'demo-citizen', guest: false })).toMatchObject({ role: 'citizen', accountId: 'demo-citizen' })
  })
  it('keeps a role it knows', async () => {
    expect(await open({ role: 'official', accountId: null, guest: false })).toMatchObject({ role: 'official' })
  })
})
