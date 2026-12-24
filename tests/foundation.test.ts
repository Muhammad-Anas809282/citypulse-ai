import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { navForRole, navItems } from '@/config/navigation'
import { CURRENT_PHASE } from '@/config/phases'
import { roleConfig, roles } from '@/config/roles'
import { categories, departments, personas, sampleReports } from '@/data/karachi'
import { can, rolesWith } from '@/domain/access'
import { contrastPairs, contrastRatio } from '@/lib/contrast'

const css = readFileSync('src/styles/tokens.css', 'utf8')
const tokensIn = (block: string) => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]!]))
const [lightCss, darkCss] = css.split("[data-theme='dark'] {") as [string, string]
const themes = { light: tokensIn(lightCss), dark: tokensIn(darkCss) }

describe('tokens', () => {
  it('defines the same names in both themes', () => {
    expect(Object.keys(themes.dark).sort()).toEqual(Object.keys(themes.light).sort())
  })
  for (const [theme, tokens] of Object.entries(themes)) {
    it.each(contrastPairs)(`${theme}: $label meets $min`, ({ fg, bg, min }) => {
      expect(contrastRatio(tokens[fg]!, tokens[bg]!)).toBeGreaterThanOrEqual(min)
    })
  }
})

describe('navigation and access', () => {
  it('has unique paths', () => {
    expect(new Set(navItems.map((i) => i.path)).size).toBe(navItems.length)
  })
  it('describes every screen that is not built yet', () => {
    expect(navItems.filter((i) => i.phase > CURRENT_PHASE && !i.features?.length)).toEqual([])
  })
  it('can be opened by at least one role, everywhere', () => {
    expect(navItems.filter((i) => rolesWith(i.requires).length === 0)).toEqual([])
  })
  it.each(roles)('gives %s only screens it may open, and a reachable main action', (role) => {
    const items = navForRole(role).flatMap((g) => g.items)
    expect(items.every((i) => can(role, i.requires))).toBe(true)
    expect(items.map((i) => i.path)).toContain(roleConfig[role].primaryAction.path)
  })
  it('keeps department and admin powers apart', () => {
    expect(can('citizen', 'queue.manage')).toBe(false)
    expect(can('official', 'platform.configure')).toBe(false)
  })
})

describe('demo data', () => {
  it('links every category and report to something that exists', () => {
    const departmentIds = departments.map((d) => d.id)
    const categoryIds = categories.map((c) => c.id)
    expect(categories.every((c) => departmentIds.includes(c.departmentId))).toBe(true)
    expect(sampleReports.every((r) => categoryIds.includes(r.category))).toBe(true)
    expect(roles.every((r) => personas[r].role === r)).toBe(true)
  })
})
