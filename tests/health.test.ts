import { describe, expect, it } from 'vitest'
import { servicesOf } from '@/components/admin/Health'
import type { PlatformHealth } from '@/domain/platform'

const well: PlatformHealth = { database: { ok: true, ms: 4 }, entries: 12, ai: { model: true, spent: 0.2, budget: 1 }, mail: 'sent', photos: 'cloud', push: true }
const states = (h: Partial<PlatformHealth>, open = true) => Object.fromEntries(servicesOf({ ...well, ...h }, open).map((s) => [s.name, s.state]))

describe('platform health of a live build', () => {
  it('says that all is well only when it is', () => {
    expect(new Set(Object.values(states({})))).toEqual(new Set(['live']))
  })
  it('names what is broken, and what is only off', () => {
    expect(states({ database: { ok: false, ms: 0 }, mail: 'none' }, false)).toMatchObject({ Database: 'broken', 'Sign-in codes': 'broken', 'New reports': 'broken' })
    expect(states({ ai: { model: false, spent: 0, budget: 1 }, mail: 'screen', photos: 'disk', push: false })).toMatchObject({ AI: 'off', 'Sign-in codes': 'off', Photos: 'off', 'Alerts to phones': 'off' })
  })
  it('says when the day’s money for the AI is gone', () => {
    expect(servicesOf({ ...well, ai: { model: true, spent: 1, budget: 1 } }, true).find((s) => s.name === 'AI')!.detail).toContain('Word rules')
  })
})
