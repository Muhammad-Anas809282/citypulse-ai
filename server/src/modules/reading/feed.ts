import type { Filter } from 'mongodb'
import { z } from 'zod'
import { isOpen } from '@/domain/community'
import { statusOrder } from '@/domain/report'
import type { CategoryId, Citizen, Comment } from '@/domain/types'
import type { Deps } from '../../core/deps'
import type { CitizenDoc, ReportDoc, Stored } from '../../core/docs'
import { refuse } from '../../core/errors'
import { commentView, personIn, visibleTo, withAuthors } from '../../core/views'
import { may, type Who } from '../../core/who'

/** Reports and what belongs to them, filtered for whoever asks before anything leaves. */

/** Every query for reports goes through here, so none can forget who is asking. */
export const reportsFor = (deps: Deps, viewer: Who, ...more: Filter<ReportDoc>[]) => deps.on('reports').find({ $and: [visibleTo(viewer), ...more] })

/** People listed twice are one person. A hidden one has a different id on every report, so those stay apart. */
export const onePerEach = (...lists: Citizen[][]): Citizen[] => [...new Map(lists.flat().map((p) => [p.id, p])).values()]

/** Comments with everyone who wrote one, each under the name they have on that report. */
export async function voices(deps: Deps, docs: Stored<Comment>[], viewer: Who): Promise<{ comments: Comment[]; people: Citizen[] }> {
  const ids = [...new Set(docs.filter((d) => !d.official).map((d) => d.authorId))]
  const authors = new Map<string, CitizenDoc>((await deps.on('citizens').find({ _id: { $in: ids } }).toArray()).map((c) => [c._id, c]))
  const people: Citizen[] = []
  const comments = docs.map((doc) => {
    const author = doc.official ? undefined : authors.get(doc.authorId)
    if (author) people.push(personIn(deps, author, viewer, doc.reportId))
    return commentView(deps, doc, viewer, author)
  })
  return { comments, people: onePerEach(people) }
}

export const commentsOn = (deps: Deps, reportIds: string[]) => deps.on('comments').find({ reportId: { $in: reportIds } }).sort({ createdAt: 1, _id: 1 }).toArray()

/* ---------- The list ---------- */

const categories = ['flooding', 'water', 'road', 'signal', 'waste', 'electricity', 'streetlight', 'safety'] as const satisfies readonly CategoryId[]
const closed = statusOrder.filter((status) => !isOpen({ status }))
const sortedBy = { latest: 'createdAt', 'most-confirmed': 'confirmCount' } as const

export const FeedQuery = z.strictObject({
  area: z.string().trim().min(1).max(60).optional(),
  category: z.enum(categories).optional(),
  state: z.enum(['all', 'open', 'closed']).optional(),
  department: z.string().trim().min(1).max(60).optional(),
  author: z.literal('me').optional(),
  sort: z.enum(['latest', 'most-confirmed']).default('latest'),
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})

/** The last report of a page: the next one starts after it, so a new report never shifts the pages. */
const Mark = z.tuple([z.enum(['latest', 'most-confirmed']), z.number(), z.string().min(1).max(60)])

function markOf(cursor: string, sort: keyof typeof sortedBy) {
  let read: unknown
  try {
    read = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
  } catch {
    read = null
  }
  const got = Mark.safeParse(read)
  if (!got.success || got.data[0] !== sort) throw refuse.invalid('That page is not here any more. Start the list again.', { cursor: 'Not a page of this list.' })
  return { value: got.data[1], id: got.data[2] }
}

export async function feed(deps: Deps, viewer: Who, { area, category, state, department, author, sort, cursor, limit }: z.output<typeof FeedQuery>, citizenId?: string) {
  const key = sortedBy[sort]
  const where: Filter<ReportDoc>[] = []
  if (area) where.push({ area })
  if (category) where.push({ category })
  if (department) where.push({ departmentId: department })
  if (state === 'open') where.push({ status: { $nin: closed } })
  if (state === 'closed') where.push({ status: { $in: closed } })
  if (author) where.push({ authorId: citizenId })
  if (cursor) {
    const { value, id } = markOf(cursor, sort)
    where.push({ $or: [{ [key]: { $lt: value } }, { [key]: value, _id: { $lt: id } }] })
  }
  // One more than asked for says whether there is another page.
  const found = await reportsFor(deps, viewer, ...where).sort({ [key]: -1, _id: -1 }).limit(limit + 1).toArray()
  const page = found.slice(0, limit)
  const last = page.at(-1)
  const [{ reports, people }, said] = await Promise.all([withAuthors(deps, page, viewer), commentsOn(deps, page.map((r) => r._id)).then((docs) => voices(deps, docs, viewer))])
  return {
    reports,
    people: onePerEach(people, said.people),
    comments: said.comments,
    next: found.length > limit && last ? Buffer.from(JSON.stringify([sort, last[key], last._id])).toString('base64url') : null,
  }
}

/** One report, or the same answer whether it never existed or may not be seen. */
export async function oneReport(deps: Deps, viewer: Who, id: string): Promise<ReportDoc> {
  const [doc] = await reportsFor(deps, viewer, { _id: id }).limit(1).toArray()
  if (!doc) throw refuse.missing('This report')
  return doc
}

/** More than this and a desk needs pages of its own. */
const MOST_WORK = 1000

/**
 * Everything that waits for the person at a desk, however old it is. The list above starts with the newest
 * reports, and the oldest open one is just what must not be missed. Empty for whoever has no desk.
 */
export async function work(deps: Deps, viewer: Who) {
  const none = { reports: [], people: [], comments: [], next: null }
  if (viewer.kind !== 'staff') return none
  const waiting: Filter<ReportDoc>[] = [{ status: { $nin: closed } }, { status: 'resolved' }]
  if (viewer.role === 'official') {
    if (!viewer.departmentId) return none
    waiting.splice(0, waiting.length, { departmentId: viewer.departmentId, $or: [...waiting] })
  } else if (may(viewer, 'moderation.review')) {
    const [flags, appeals] = await Promise.all([deps.on('flags').find({ state: 'open' }).toArray(), deps.on('appeals').find({ state: 'open' }).toArray()])
    const flagged = await deps.on('comments').find({ _id: { $in: flags.filter((f) => f.kind === 'comment').map((f) => f.targetId) } }, { projection: { reportId: 1 } }).toArray()
    waiting.push({ _id: { $in: [...flags.filter((f) => f.kind === 'report').map((f) => f.targetId), ...flagged.map((c) => c.reportId), ...appeals.map((a) => a.reportId)] } })
  }
  const found = await reportsFor(deps, viewer, { $or: waiting }).sort({ createdAt: 1 }).limit(MOST_WORK).toArray()
  const [{ reports, people }, said] = await Promise.all([withAuthors(deps, found, viewer), commentsOn(deps, found.map((r) => r._id)).then((docs) => voices(deps, docs, viewer))])
  return { reports, people: onePerEach(people, said.people), comments: said.comments, next: null }
}
