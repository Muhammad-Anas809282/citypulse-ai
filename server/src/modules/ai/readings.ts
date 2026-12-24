import { z } from 'zod'
import { insults, severityClues } from '@/data/ai/lexicon'
import { readCity } from '@/data/ai/cityReading'
import { readComment } from '@/data/ai/moderation'
import { readRisk } from '@/data/ai/risk'
import type { EvidenceReading } from '@/data/ai/evidence'
import type { AnsweredBy } from '@/data/ai/reportReading'
import type { Insight } from '@/domain/insight'
import type { RiskReading } from '@/domain/priority'
import type { Report } from '@/domain/types'
import type { Deps } from '../../core/deps'
import type { ReportDoc } from '../../core/docs'
import { asReport, openCity, wholeCity } from './city'
import { ask, canAsk } from './gemini'
import { copiesOf } from './photos'
import { saysTheSame } from './words'

const sure = z.number().min(0).max(1)

/* ---------- Danger ---------- */

const hurries = severityClues.filter((c) => c.points > 0)
const Risk = z.strictObject({ reasons: z.array(z.enum(hurries.map((c) => c.reason) as [string, ...string[]])).max(4) })
/** As in `readRisk`: this many points together are the most danger a report can describe. */
const MOST_DANGER = 4

/**
 * What the words say, and what a model also finds in them. It picks reasons from our list, and each keeps the weight we
 * gave it. It can add a reason and never take one away, so nobody can talk a danger out of a report.
 */
export async function readDanger(deps: Deps, report: Pick<Report, 'id' | 'title' | 'body'>, byRules: RiskReading): Promise<{ risk: RiskReading; source: AnsweredBy }> {
  const heard = await ask(deps, {
    task: 'risk', version: 'risk-1', reportId: report.id, most: 300, shape: Risk,
    instructions: 'Read one city problem that a resident of Karachi reported. Pick the reasons to hurry that it really states. Pick none when it states none.',
    words: { title: report.title, report: report.body },
  })
  if (!heard.ok) return { risk: byRules, source: 'rules' }
  const found = hurries.filter((c) => byRules.dangerReasons.includes(c.reason) || heard.value.reasons.includes(c.reason)).sort((a, b) => b.points - a.points)
  return { risk: { ...byRules, danger: Math.min(1, found.reduce((n, c) => n + c.points, 0) / MOST_DANGER), dangerReasons: found.map((c) => c.reason) }, source: 'gemini' }
}

export async function storeRisk(deps: Deps, reportId: string): Promise<void> {
  const [doc, { signals }] = await Promise.all([deps.on('reports').findOne({ _id: reportId }), openCity(deps)])
  if (!doc) return
  const report = asReport(doc)
  const { risk, source } = await readDanger(deps, report, readRisk(report, signals))
  // The version stays: this is the server's own note, and an official who is deciding at this moment must not be turned away by it.
  await deps.on('reports').updateOne({ _id: reportId }, { $set: { risk: { ...risk, at: deps.now(), source } } })
}

const plain = ({ danger, dangerReasons, outlook, outlookReason }: RiskReading): RiskReading => ({ danger, dangerReasons, outlook, outlookReason })
/** Every open report. One that nothing has read yet is read by the rules now. */
export async function risksOf(deps: Deps): Promise<Record<string, RiskReading>> {
  const { docs, signals } = await openCity(deps)
  return Object.fromEntries(docs.map((d: Partial<ReportDoc>) => [d._id!, plain(d.risk ?? readRisk(asReport(d), signals))]))
}

/* ---------- Comments ---------- */

const CommentShape = z.strictObject({
  problem: z.enum(['none', 'insult', 'selling', 'private']).describe('insult: insults or threatens someone. selling: advertises something. private: gives a phone number, a home address or an identity number of a person.'),
  sure,
  words: z.array(z.string()).max(3).describe('The words that show it, copied exactly.'),
})
/** Below this it says nothing. A person's time is worth more than a guess. */
const WORTH_A_LOOK = 0.6

export async function commentReading(deps: Deps, body: string): Promise<ReturnType<typeof readComment>> {
  const byRules = readComment(body)
  if (byRules) return byRules
  const heard = await ask(deps, {
    // Someone is waiting for their comment to appear.
    task: 'comment', version: 'comment-1', most: 250, patience: 5000, shape: CommentShape,
    instructions: 'Read one comment under a report of a city problem in Karachi. Say whether a moderator should look at it. Anger about the problem or about slow work is allowed and is no insult.',
    words: { comment: body },
  })
  if (!heard.ok || heard.value.problem === 'none' || heard.value.sure < WORTH_A_LOOK) return null
  const { problem, sure: confidence, words } = heard.value
  return { reason: problem, words: words.filter((w) => w.trim() && body.includes(w)), confidence: Math.min(0.95, confidence) }
}

/* ---------- Proof of a repair ---------- */

const PERSON: EvidenceReading = { verdict: 'person', confidence: null, text: 'A person has to look at this. The citizen will compare your photo with theirs.' }
const Evidence = z.strictObject({
  samePlace: z.enum(['yes', 'no', 'cannot tell']),
  problem: z.enum(['gone', 'still there', 'cannot tell']),
  sure,
})
/** Below this, it is no more than a guess. */
const CERTAIN = 0.7

/** Sets the first new photo beside the citizen's. The model picks what it sees, and the sentences are ours. */
export async function compareProof(deps: Deps, doc: ReportDoc, proof: string[], staffId: string, mayLook: boolean): Promise<{ reading: EvidenceReading | null; source: AnsweredBy }> {
  if (!proof.length) return { reading: null, source: 'rules' }
  const byRules = { reading: PERSON, source: 'rules' as const }
  if (!mayLook || !canAsk(deps)) return byRules
  const theirs = doc.media.flatMap((m) => (m.source === 'upload' && m.kind === 'image' ? [m.fileKey] : [])).slice(0, 1)
  const [before] = await copiesOf(deps, theirs, { reportId: doc._id })
  const [after] = await copiesOf(deps, proof.slice(0, 1), { ownerId: staffId, ownerKind: 'staff' })
  if (!before || !after) return byRules
  const heard = await ask(deps, {
    task: 'evidence', version: 'evidence-1', reportId: doc._id, most: 200, shape: Evidence,
    instructions: 'The first photo shows a city problem in Karachi. The second was taken by a repair crew. Say whether both show the same place, and whether the problem is gone. Light, weather and angle may differ.',
    words: { category: doc.category, problem: doc.title }, photos: [before.jpeg, after.jpeg],
  })
  if (!heard.ok) return byRules
  const { samePlace, problem, sure: confidence } = heard.value
  const say = (verdict: EvidenceReading['verdict'], text: string) => ({ reading: { verdict, text, confidence: Math.min(0.97, confidence) }, source: 'gemini' as const })
  if (confidence < CERTAIN) return { reading: PERSON, source: 'gemini' }
  if (samePlace === 'no') return say('doubt', 'This looks like a different place. Check that it is the right photo.')
  if (problem === 'still there') return say('doubt', 'The problem still seems to show. Take another photo once the work is done.')
  return samePlace === 'yes' && problem === 'gone' ? say('match', 'Same place, and the problem looks fixed.') : { reading: PERSON, source: 'gemini' }
}

/* ---------- Better words for what the rules found ---------- */

interface Sentence { id: string; title: string; body: string }
const Reworded = z.strictObject({ items: z.array(z.strictObject({ id: z.string(), title: z.string(), body: z.string() })).max(6) })

/** The findings stay the rules' own. A model may only say them better, and a sentence that says anything else is dropped. */
export async function reworded<T extends Sentence>(deps: Deps, task: 'insights' | 'route', items: T[]): Promise<{ items: T[]; source: AnsweredBy }> {
  const asWritten = { items, source: 'rules' as const }
  if (!items.length) return asWritten
  const heard = await ask(deps, {
    task, version: `${task}-1`, most: 900, patience: 8000, shape: Reworded,
    instructions: 'Say each item more clearly, in plain British English, for a resident of Karachi. Keep every number, every name of a place, every quote and every "no" or "not" exactly as it is. Add nothing. Keep each about as long as it was, and keep its id.',
    words: { items: items.map(({ id, title, body }) => ({ id, title, body })) },
  })
  if (!heard.ok) return asWritten
  let changed = false
  const better = items.map((item) => {
    const said = heard.value.items.find((i) => i.id === item.id)
    if (!said || !saysTheSame(item.title, said.title) || !saysTheSame(item.body, said.body)) return item
    // Insults do not become ours by way of a model.
    if (readComment(`${said.title} ${said.body}`)?.words.some((w) => insults.includes(w))) return item
    changed = true
    return { ...item, title: said.title.trim(), body: said.body.trim() }
  })
  return changed ? { items: better, source: 'gemini' } : asWritten
}

export async function cityInsights(deps: Deps): Promise<{ insights: Insight[]; source: AnsweredBy; at: number }> {
  const { reports, signals, districts, departments } = await wholeCity(deps)
  const now = deps.now()
  const { items, source } = await reworded(deps, 'insights', readCity({ reports, signals, districts, departments, now }))
  return { insights: items, source, at: now }
}
