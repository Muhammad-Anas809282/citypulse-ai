import type { Filter } from 'mongodb'
import { z } from 'zod'
import type { Deps } from '../../core/deps'
import type { CitizenDoc, ReportDoc } from '../../core/docs'
import { personIn, withAuthors } from '../../core/views'
import type { Who } from '../../core/who'
import { reportsFor } from './feed'

/**
 * Reports, people and areas that hold every word. Whole words are found by the text index and ranked first.
 * The beginnings of words are matched after, so half a word, Roman Urdu and Urdu are found too.
 */

export const SearchQuery = z.strictObject({ q: z.string().max(80).default('') })

const MOST_REPORTS = 20
const MOST_PEOPLE = 10
const MOST_WORDS = 6
/** A search that takes longer is given up, so nobody can tie up the database with one. */
const PATIENCE = 3000

/** Signs and controls end a word, as spaces do. So nothing typed can be read as a pattern or a text operator. */
export const wordsOf = (q: string) => q.toLowerCase().split(/[\s\p{P}\p{S}\p{C}]+/u).filter(Boolean).slice(0, MOST_WORDS)
/** A word that starts with this one. Escaped all the same, in case the split above ever lets a sign through. */
export const startOfWord = (word: string) => `(?:^|[^\\p{L}\\p{M}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`

export async function search(deps: Deps, viewer: Who, q: string) {
  const words = wordsOf(q)
  if (!words.length) return { reports: [], people: [], areas: [], authors: [] }
  const patterns = words.map(startOfWord)
  const tests = patterns.map((p) => new RegExp(p, 'iu'))
  const matches = (text: string) => tests.every((t) => t.test(text))
  const holds = (pattern: string) => ({ $regex: pattern, $options: 'i' })

  const [categories, areas] = await Promise.all([deps.on('categories').find().toArray(), deps.on('areas').find().toArray()])
  const everyWord: Filter<ReportDoc>[] = patterns.map((pattern, i) => ({
    $or: [
      ...(['_id', 'title', 'body', 'place', 'area'] as const).map((field) => ({ [field]: holds(pattern) })),
      { category: { $in: categories.filter((c) => tests[i]!.test(c.label)).map((c) => c._id) } },
    ],
  }))

  const whole = await reportsFor(deps, viewer, { $text: { $search: words.map((w) => `"${w}"`).join(' ') } })
    .sort({ score: { $meta: 'textScore' } }).limit(MOST_REPORTS).maxTimeMS(PATIENCE).toArray()
  const begun = whole.length < MOST_REPORTS
    ? await reportsFor(deps, viewer, { _id: { $nin: whole.map((r) => r._id) } }, ...everyWord).sort({ createdAt: -1 }).limit(MOST_REPORTS - whole.length).maxTimeMS(PATIENCE).toArray()
    : []

  const everyName: Filter<CitizenDoc>[] = patterns.map((pattern) => ({ $or: [{ name: holds(pattern) }, { homeArea: holds(pattern) }] }))
  const [found, { reports, people: authors }] = await Promise.all([
    deps.on('citizens').find({ $and: [{ hideName: { $ne: true } }, ...everyName] }).sort({ name: 1, _id: 1 }).limit(MOST_PEOPLE).maxTimeMS(PATIENCE).toArray(),
    withAuthors(deps, [...whole, ...begun], viewer),
  ])
  return { reports, people: found.map((c) => personIn(deps, c, viewer, '')), areas: areas.map((a) => a._id).filter(matches), authors }
}
