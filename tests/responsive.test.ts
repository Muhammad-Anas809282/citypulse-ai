import { describe, expect, it } from 'vitest'
import { screens, shapeAt } from '@/app/screens'
import { childScreens, navForRole, navItems, tabsFor } from '@/config/navigation'
import { roleConfig, roles } from '@/config/roles'
import { can } from '@/domain/access'
import { failureOf } from '@/lib/failure'
import { cssEase, ease, time } from '@/lib/motion'
import { isDismissed, nextHeight, restAt, sheetHeights, stepHeight, stopsIn } from '@/lib/snap'

describe('the bottom bar', () => {
  it.each(roles)('gives %s four screens from their own menu', (role) => {
    const tabs = tabsFor(role)
    const menu = navForRole(role).flatMap((g) => g.items)
    expect(tabs).toHaveLength(4)
    expect(tabs.every((t) => menu.includes(t.item) && can(role, t.item.requires))).toBe(true)
    expect(new Set(tabs.map((t) => t.item.path)).size).toBe(4)
  })
  it.each(roles)('fits five names side by side on a small phone, for %s', (role) => {
    expect(tabsFor(role).every((t) => t.short.length <= 9)).toBe(true)
  })
  it('includes the main action of every role, and draws at most one as a button', () => {
    for (const role of roles) {
      expect(tabsFor(role).map((t) => t.item.path)).toContain(roleConfig[role].primaryAction.path)
      expect(tabsFor(role).filter((t) => t.main).length).toBeLessThanOrEqual(1)
    }
  })
  it('names only screens that exist', () => {
    expect(roles.flatMap(tabsFor).every((t) => navItems.includes(t.item))).toBe(true)
  })
})

describe('a sheet over a map', () => {
  const stops = stopsIn(700)
  it('leaves most of the space to the map when low, and nearly none when full', () => {
    expect(stops.low / 700).toBeGreaterThan(0.8)
    expect(stops.half / 700).toBeCloseTo(0.45, 2)
    expect(stops.full).toBeLessThan(20)
  })
  it('settles at the nearest height when let go slowly', () => {
    expect(restAt(stops.half + 30, 0.1, stops)).toBe('half')
    expect(restAt(stops.low - 10, -0.1, stops)).toBe('low')
    expect(restAt(stops.full + 40, 0, stops)).toBe('full')
  })
  it('goes one step the way it was flicked, however short the drag', () => {
    expect(restAt(stops.low - 12, -1, stops)).toBe('half')
    expect(restAt(stops.half + 12, 1, stops)).toBe('low')
    expect(restAt(stops.half - 12, -1, stops)).toBe('full')
  })
  it('stays at the end when flicked past it', () => {
    expect(restAt(stops.low + 40, 2, stops)).toBe('low')
    expect(restAt(stops.full - 5, -2, stops)).toBe('full')
  })
  it('has no useless middle height on a phone turned sideways', () => {
    const short = stopsIn(240)
    expect(short.half).toBe(short.full)
    expect(short.low).toBeGreaterThan(short.full)
  })
  it('never puts low above full, however little space there is', () => {
    for (const space of [0, 60, 120, 200, 400, 1200]) expect(stopsIn(space).low).toBeGreaterThanOrEqual(stopsIn(space).full)
  })
  it('moves by key without falling off either end, and by press in a circle', () => {
    expect([stepHeight('low', -1), stepHeight('low', 1), stepHeight('full', 1)]).toEqual(['low', 'half', 'full'])
    expect(sheetHeights.map(nextHeight)).toEqual(['half', 'full', 'low'])
  })
  it('lets a dialog go when it is pulled far or fast, and not when it is only touched', () => {
    expect(isDismissed(20, 0.1, 500)).toBe(false)
    expect(isDismissed(190, 0, 900)).toBe(true)
    expect(isDismissed(90, 0, 200)).toBe(true)
    expect(isDismissed(24, 1.2, 500)).toBe(true)
  })
})

describe('a screen that does not open', () => {
  it('blames the connection when the browser is offline or the file was lost', () => {
    expect(failureOf(new Error('anything'), false)).toBe('connection')
    for (const words of ['Failed to fetch dynamically imported module: /assets/Feed.js', 'error loading dynamically imported module', 'Importing a module script failed.', 'Unable to preload CSS for /assets/map.css']) {
      expect(failureOf(new TypeError(words), true)).toBe('connection')
    }
  })
  it('owns up to a fault of its own', () => {
    expect(failureOf(new TypeError("Cannot read properties of undefined (reading 'id')"), true)).toBe('fault')
    expect(failureOf('odd', true)).toBe('fault')
  })
})

describe('screen files', () => {
  it('has a file for every finished screen, and none that leads nowhere', () => {
    const paths = [...navItems, ...childScreens].map((s) => s.path)
    expect(paths.filter((p) => !screens[p])).toEqual([])
    expect(Object.keys(screens).filter((p) => !paths.includes(p))).toEqual([])
  })
  it('holds the place of a screen in its own shape, whatever is in its address', () => {
    expect(shapeAt('/citizen/map')).toBe('map')
    expect(shapeAt('/citizen/incidents/KHI-2041')).toBe('detail')
    expect(shapeAt('/nowhere')).toBe('plain')
  })
})

describe('motion', () => {
  it('leaves faster than it arrives, and stays under half a second', () => {
    expect(time.leave).toBeLessThan(time.quick)
    expect(Math.max(...Object.values(time))).toBeLessThan(0.5)
  })
  it('says the same curve to the browser and to the library', () => {
    expect(cssEase).toBe(`cubic-bezier(${ease.out.join(', ')})`)
  })
})
