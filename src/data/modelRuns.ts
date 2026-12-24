import type { ModelRun } from '@/domain/intelligence'
import type { CategoryId, FirstDepartmentId, Severity } from '@/domain/types'
import { seeded } from '@/lib/random'
import { categories } from './karachi'

/**
 * Twelve invented weeks of AI readings beside what people decided. The AI screens count every figure
 * from these rows and the live reports.
 */
const DAY = 86_400_000
const DAYS = 84
const owner = (id: CategoryId) => categories.find((c) => c.id === id)!.departmentId as FirstDepartmentId

/** What it tends to confuse each problem with, and how often it is right about it at the start and now. */
const habits: Record<CategoryId, { share: number; right: [number, number]; confused: CategoryId[] }> = {
  flooding: { share: 0.22, right: [0.84, 0.92], confused: ['water', 'road'] },
  water: { share: 0.15, right: [0.78, 0.88], confused: ['flooding', 'flooding', 'road'] },
  road: { share: 0.17, right: [0.88, 0.94], confused: ['safety', 'flooding'] },
  waste: { share: 0.18, right: [0.92, 0.96], confused: ['flooding', 'safety'] },
  electricity: { share: 0.12, right: [0.86, 0.93], confused: ['streetlight', 'streetlight', 'safety'] },
  streetlight: { share: 0.08, right: [0.82, 0.91], confused: ['electricity'] },
  signal: { share: 0.05, right: [0.9, 0.95], confused: ['streetlight'] },
  safety: { share: 0.03, right: [0.66, 0.78], confused: ['road', 'electricity'] },
}
const levels: Severity[] = ['low', 'moderate', 'high', 'critical']

export function seedModelRuns(now: number): ModelRun[] {
  const random = seeded(907)
  const rows: ModelRun[] = []
  const kinds = Object.keys(habits) as CategoryId[]
  for (let back = DAYS; back >= 1; back--) {
    const age = back / DAYS
    const count = 16 + Math.floor(random.next() * 9)
    for (let i = 0; i < count; i++) {
      let roll = random.next()
      const truth = kinds.find((k) => (roll -= habits[k].share) < 0) ?? 'waste'
      const { right, confused } = habits[truth]
      const skill = right[0] * age + right[1] * (1 - age)
      // How sure it says it is: mostly high, lower for the problems it finds hard.
      const confidence = Math.round(Math.min(0.98, Math.max(0.42, 0.98 - random.next() ** 3 * 0.52 - (0.95 - skill) * 0.35)) * 100) / 100
      // How often that is true. It is honest near the top, and too sure of itself in the middle.
      const correct = random.next() < Math.min(0.985, confidence + (confidence > 0.85 ? 0.03 : -0.05) - age * 0.06)
      const said = correct ? truth : random.pick(confused)
      const finalSeverity = levels[Math.min(3, Math.floor(random.next() ** 1.25 * 4))]!
      const off = random.next() < 0.17 - 0.05 * (1 - age)
      const severity = off ? levels[Math.max(0, Math.min(3, levels.indexOf(finalSeverity) + (random.next() < 0.6 ? 1 : -1)))]! : finalSeverity
      const odd = random.next() < 0.045
      const verdict = odd || confidence < 0.55 ? 'review' : 'clear'
      rows.push({
        id: `run-${rows.length}`, at: now - back * DAY + Math.round(random.next() * DAY * 0.9), category: said, confidence: odd ? Math.min(confidence, 0.62) : confidence, severity, departmentId: owner(said), verdict,
        final: { category: truth, severity: finalSeverity, departmentId: owner(truth) },
        refused: odd ? random.next() < 0.72 : random.next() < 0.006,
      })
    }
  }
  return rows
}
