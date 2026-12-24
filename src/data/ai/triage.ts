import { findDuplicates, judge, ownerOf, TITLE_MAX, type ReportDraft, type Suggestion, type Triage } from '@/domain/reporting'
import { privateDetailIn } from '@/domain/community'
import type { Category, CategoryId, DrawnMedia, MediaAsset, Report, Severity } from '@/domain/types'
import { detectionsFor, emergencyWords, insults, issues, offTopicWords, reassurances, romanUrduWords, sceneEvidence, severityClues, type Issue } from './lexicon'
import { refusing } from '../refusing'

export type TriageStage = 'read' | 'moderate' | 'classify' | 'severity' | 'duplicates' | 'department'
export const triageStages: TriageStage[] = ['read', 'moderate', 'classify', 'severity', 'duplicates', 'department']

export interface TriageInput {
  draft: ReportDraft
  categories: Category[]
  /** Reports already in the city. A real service would look these up itself. */
  reports: Report[]
}

/** The door to the model. Gemini, behind an Express route, can implement the same call. */
export interface TriageService {
  /** `onStage` fires as each part of the answer arrives. Aborting the signal rejects the promise. */
  analyse(input: TriageInput, options: { signal: AbortSignal; onStage: (done: TriageStage, soFar: Triage) => void }): Promise<Triage>
}

/* ---------- Reading words ---------- */

const URDU = /[\u0600-\u06ff]/
/** Lower case, no punctuation, with a space at each end so whole words can be matched. */
const clean = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()} `
const has = (text: string, phrase: string) => (URDU.test(phrase) ? text.includes(phrase) : text.includes(` ${phrase} `) || text.includes(` ${phrase}s `))
const found = (text: string, phrases: string[]) => phrases.filter((p) => has(text, p))

function languageOf(text: string): Triage['language'] {
  if (URDU.test(text)) return 'Urdu'
  return found(text, romanUrduWords).length >= 2 ? 'Roman Urdu' : 'English'
}

/** Which of these words and phrases a text uses. */
export const wordsIn = (text: string, phrases: string[]) => distinct(found(clean(text), phrases))

/** Reasons to hurry that the words give, strongest first. */
export const dangerIn = (text: string) => severityClues.filter((c) => c.points > 0 && found(clean(text), c.words).length > 0).sort((a, b) => b.points - a.points)

/** Drops words already covered by a longer match, so "manhole" is not listed beside "manhole cover". */
const distinct = (words: string[]) => words.filter((w) => !words.some((other) => other !== w && other.includes(w)))
const quote = (words: string[]) => words.map((w) => `“${w}”`).join(' and ')
const percent = (n: number) => Math.min(0.97, Math.max(0, Math.round(n * 100) / 100))
const isDrawn = (m: MediaAsset): m is DrawnMedia => m.source === undefined

/* ---------- Classification ---------- */

interface Reading {
  issue: Issue | null
  scores: Map<CategoryId, number>
  words: string[]
}

/** Longer phrases say more than single words. A photo the model can see says most. */
function classify(text: string, photos: DrawnMedia[]): Reading {
  const scores = new Map<CategoryId, number>()
  let best: { issue: Issue; score: number; words: string[] } | null = null
  for (const issue of issues) {
    const words = found(text, issue.words)
    const score =
      words.reduce((n, w) => n + (w.includes(' ') ? 3 : 2), 0) + photos.filter((p) => !p.fixed && sceneEvidence[p.scene].issue === issue.id).length * 6
    if (!score) continue
    scores.set(issue.category, (scores.get(issue.category) ?? 0) + score)
    if (!best || score > best.score) best = { issue, score, words }
  }
  if (!best) return { issue: null, scores, words: [] }
  const top = [...scores].sort((a, b) => b[1] - a[1])[0]![0]
  // Several clues for one category can outweigh the single strongest problem.
  if (best.issue.category !== top) {
    const within = issues.filter((i) => i.category === top).map((issue) => ({ issue, words: found(text, issue.words) }))
    const leader = within.sort((a, b) => b.words.length - a.words.length)[0]!
    return { ...leader, scores }
  }
  return { issue: best.issue, scores, words: best.words }
}

const kindOf = (report: Report) => classify(clean(`${report.title} ${report.body}`), []).issue?.id ?? null

/* ---------- Severity ---------- */

const basePoints: Record<Severity, number> = { low: 0, moderate: 1, high: 2, critical: 3 }

function weigh(text: string, issue: Issue | null): Suggestion<Severity> {
  const clues = severityClues.filter((c) => found(text, c.words).length)
  const points = basePoints[issue?.base ?? 'moderate'] + clues.reduce((n, c) => n + c.points, 0)
  const limits: [Severity, number][] = [['low', 0.8], ['moderate', 2.6], ['high', 4.2], ['critical', Infinity]]
  const index = limits.findIndex(([, limit]) => points < limit)
  const value = limits[index]![0]
  // Less certain when the score sits close to the line between two levels.
  const edge = Math.min(...limits.slice(0, 3).map(([, limit]) => Math.abs(limit - points)))
  const strongest = [...clues].sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).slice(0, 3)
  return {
    value,
    confidence: percent(0.68 + Math.min(edge, 1) * 0.22 + (issue ? 0.04 : -0.2)),
    reasons: strongest.length ? strongest.map((c) => c.reason) : [issue ? `Usual level for this kind of problem` : 'Not enough detail to judge'],
    alternatives: limits.map(([level]) => level).filter((_, i) => Math.abs(i - index) === 1),
  }
}

/* ---------- Title ---------- */

function headline(draft: ReportDraft, issue: Issue | null): string {
  const firstSentence = draft.body.trim().split(/[.!?۔\n]/)[0]!.trim()
  if (!issue) return firstSentence.slice(0, 60)
  const spot = draft.place.split(',')[0]!.trim()
  const lead = /^(?:near|behind|opposite|outside|inside|under|over|next to|in front of|at|on)\b/i
  const where = !spot ? `in ${draft.area ?? 'Karachi'}` : lead.test(spot) ? spot[0]!.toLowerCase() + spot.slice(1) : `near ${spot}`
  return `${issue.title} ${where}`.slice(0, TITLE_MAX)
}

/* ---------- The whole reading ---------- */

/** Everything the simulated model concludes. Same input, same answer. */
export function readReport({ draft, categories, reports }: TriageInput): Triage {
  const text = clean(`${draft.body} ${draft.place}`)
  const body = clean(draft.body)
  const calm = body.replace(reassurances, ' ')
  const photos = draft.media.filter(isDrawn)
  const { issue, scores, words } = classify(body, photos)

  const ranked = [...scores].sort((a, b) => b[1] - a[1])
  const total = ranked.reduce((n, [, s]) => n + s, 0)
  const seen = issue && photos.find((p) => sceneEvidence[p.scene].issue === issue.id)
  const category: Triage['category'] = issue && {
    value: issue.category,
    confidence: percent((scores.get(issue.category) ?? 0) / (total + 1)),
    reasons: [...(seen ? [`The ${seen.kind === 'video' ? 'video' : 'photo'} shows ${sceneEvidence[seen.scene].seen}`] : []), ...(words.length ? [`You wrote ${quote(distinct(words).slice(0, 2))}`] : [])],
    alternatives: ranked.map(([id]) => id).filter((id) => id !== issue.category).slice(0, 2),
  }

  const offTopic = found(text, offTopicWords)
  const civic = issue !== null && (offTopic.length === 0 || (scores.get(issue.category) ?? 0) >= 5)
  const owner = issue ? ownerOf(issue.category, categories) : 'commissioner'
  const label = categories.find((c) => c.id === issue?.category)?.label.toLowerCase()

  return {
    language: languageOf(body),
    title: headline(draft, issue),
    category,
    severity: weigh(calm, issue),
    department: {
      value: owner,
      confidence: category ? percent(category.confidence + 0.02) : 0.4,
      reasons: [label ? `Looks after ${label} across Karachi` : 'Handles cases that do not fit one department'],
      alternatives: [],
    },
    moderation: judge({ privateDetail: privateDetailIn(`${draft.body} ${draft.place}`), insult: found(text, insults)[0] ?? null, civic }),
    duplicates: issue && draft.position ? findDuplicates({ position: draft.position, category: issue.category, kind: issue.id }, reports, kindOf) : [],
    emergency: found(calm, emergencyWords).length > 0,
    evidence: distinct(words),
    detections: Object.fromEntries(photos.map((p) => [p.id, detectionsFor(p.scene, p.framing)])),
  }
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason)
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason) }, { once: true })
  })

/** Reads at once, then hands over each part with a pause, the way a streamed answer would arrive. */
const pace: Record<TriageStage, number> = { read: 900, moderate: 850, classify: 1100, severity: 850, duplicates: 950, department: 700 }

const simulated: TriageService = {
  async analyse(input, { signal, onStage }) {
    const triage = readReport(input)
    for (const stage of triageStages) {
      await wait(pace[stage], signal)
      onStage(stage, triage)
    }
    return triage
  },
}
export const triageService: TriageService = import.meta.env.VITE_DATA_MODE === 'live' ? refusing<TriageService>() : simulated
