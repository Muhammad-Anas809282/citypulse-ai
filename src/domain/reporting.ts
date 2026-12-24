import { isOpen, privateDetailIn } from './community'
import { distance, type LatLng } from './geo'
import type { CategoryId, Category, DepartmentId, MediaAsset, ModerationVerdict, Report, Severity, TriageField, TriageRecord } from './types'

/** Rules for making a report. Everything here is policy, so it holds whichever model does the reading. */

/* ---------- The draft ---------- */

export const MEDIA_MAX = 3
export const BODY_MIN = 15
export const BODY_MAX = 500
export const PLACE_MAX = 80
export const TITLE_MAX = 80

export interface ReportDraft {
  media: MediaAsset[]
  body: string
  position: LatLng | null
  area: string | null
  place: string
  /** Where the pin stood when the landmark was named. */
  placeAt?: LatLng | null
}

export const wizardSteps = ['evidence', 'location', 'check', 'preview'] as const
export type WizardStep = (typeof wizardSteps)[number]

export function bodyProblem(body: string): string | null {
  const text = body.trim()
  if (text.length < BODY_MIN) return text ? 'Add a little more, so a crew knows what to bring.' : 'Say what is wrong in a few words.'
  if (text.length > BODY_MAX) return `Shorten this to ${BODY_MAX} characters.`
  const detail = privateDetailIn(text)
  return detail && `Remove the ${detail}. Reports are public.`
}

export function placeProblem(place: string): string | null {
  const text = place.trim()
  if (text.length < 3) return 'Add a landmark or street name.'
  if (text.length > PLACE_MAX) return `Shorten this to ${PLACE_MAX} characters.`
  const detail = privateDetailIn(text)
  return detail && `Remove the ${detail}. Reports are public.`
}

export function titleProblem(title: string): string | null {
  const text = title.trim()
  if (text.length < 5) return 'Give the report a short title.'
  if (text.length > TITLE_MAX) return `Shorten this to ${TITLE_MAX} characters.`
  const detail = privateDetailIn(text)
  return detail && `Remove the ${detail}. Reports are public.`
}

/** A landmark named further than this from the pin probably belongs to the old spot. */
export const PLACE_REACH = 1500

/** How far the pin has moved since the landmark was named, once that is too far to be the same place. */
export function placeAdrift({ place, placeAt, position }: ReportDraft): number | null {
  if (!place.trim() || !placeAt || !position) return null
  const metres = distance(placeAt, position)
  return metres > PLACE_REACH ? metres : null
}

export const evidenceReady = (d: ReportDraft) => !bodyProblem(d.body)
export const locationReady = (d: ReportDraft) => Boolean(d.position && d.area) && !placeProblem(d.place) && placeAdrift(d) === null

/** The furthest step this draft may open. Stops a saved link from jumping past missing answers. */
export function furthestStep(d: ReportDraft, checked: boolean): WizardStep {
  if (!evidenceReady(d)) return 'evidence'
  if (!locationReady(d)) return 'location'
  return checked ? 'preview' : 'check'
}

/** Changes whenever the AI would need to read the draft again. */
export const draftKey = (d: ReportDraft) => JSON.stringify([d.media.map((m) => m.id), d.body.trim(), d.area, d.place.trim(), d.position?.map((n) => n.toFixed(4))])

/* ---------- What a model answers ---------- */

export interface Suggestion<T> {
  value: T
  /** 0 to 1. */
  confidence: number
  reasons: string[]
  alternatives: T[]
}

/** Position within a photo, in percent of its width and height. */
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface Detection {
  label: string
  confidence: number
  box: Box
}

export interface ModerationCheck {
  id: 'private' | 'respect' | 'civic'
  ok: boolean
  text: string
}

export interface Moderation {
  verdict: ModerationVerdict
  checks: ModerationCheck[]
}

export interface DuplicateMatch {
  reportId: string
  metres: number
  /** True when it is probably the same problem, not just a similar one. */
  likely: boolean
}

export interface Triage {
  language: 'English' | 'Urdu' | 'Roman Urdu'
  title: string
  /** Null when the model cannot tell. The person then chooses. */
  category: Suggestion<CategoryId> | null
  severity: Suggestion<Severity>
  department: Suggestion<DepartmentId>
  moderation: Moderation
  duplicates: DuplicateMatch[]
  /** The words suggest someone is hurt or trapped right now. */
  emergency: boolean
  /** The person's own words that pointed to this answer. */
  evidence: string[]
  /** By media id. Only for media the model can really see. */
  detections: Record<string, Detection[]>
}

/** Below this, the interface asks the person to check instead of stating a result. */
export const SURE = 0.6

/* ---------- Moderation policy ---------- */

export function judge({ privateDetail, insult, civic }: { privateDetail: string | null; insult: string | null; civic: boolean }): Moderation {
  return {
    // Private details and insults must go before anyone sees them. An unclear topic only needs a person to look.
    verdict: privateDetail || insult ? 'blocked' : civic ? 'clear' : 'review',
    checks: [
      { id: 'private', ok: !privateDetail, text: privateDetail ? `Contains a ${privateDetail}` : 'No phone or CNIC numbers' },
      { id: 'respect', ok: !insult, text: insult ? `Contains an insult: “${insult}”` : 'Respectful language' },
      { id: 'civic', ok: civic, text: civic ? 'A city problem' : 'May not be a city problem' },
    ],
  }
}

/** Administrators decide how sure the AI has to be before a department sees a report that no person has read. */
export const askWhenUnsure = <T extends Pick<Report, 'triage'>>(report: T, sure: number): T =>
  report.triage?.verdict === 'clear' && report.triage.confidence < sure ? { ...report, triage: { ...report.triage, verdict: 'review' } } : report

/* ---------- Duplicates ---------- */

export const NEARBY_METRES = 1000
const related: Partial<Record<CategoryId, CategoryId>> = { flooding: 'water', water: 'flooding', electricity: 'streetlight', streetlight: 'electricity' }

/**
 * Open reports close enough to be the same problem, best match first. `kindOf` names the exact
 * problem in a report, so a pothole is never matched to a manhole beside it.
 */
export function findDuplicates(
  draft: { position: LatLng; category: CategoryId; kind: string | null },
  reports: Report[],
  kindOf: (report: Report) => string | null,
  limit = 3,
): DuplicateMatch[] {
  return reports
    .filter((r) => isOpen(r) && (r.category === draft.category || r.category === related[draft.category]))
    .map((r) => {
      const metres = distance(r.position, draft.position)
      const same = r.category === draft.category
      const sameKind = same && draft.kind !== null && kindOf(r) === draft.kind
      const closeness = metres <= 150 ? 0.4 : metres <= 400 ? 0.25 : 0.1
      const score = (sameKind ? 0.5 : same ? 0.3 : 0.15) + closeness
      return { reportId: r.id, metres, likely: score >= 0.75, score }
    })
    .filter((m) => m.metres <= NEARBY_METRES)
    .sort((a, b) => b.score - a.score || a.metres - b.metres)
    .slice(0, limit)
    .map(({ reportId, metres, likely }) => ({ reportId, metres, likely }))
}

/* ---------- Final choices ---------- */

export interface Choices {
  title: string
  category: CategoryId
  severity: Severity
  departmentId: DepartmentId
}

/** While a report is being made, the problem may still be unknown. */
export type DraftChoices = Omit<Choices, 'category'> & { category: CategoryId | null }

export const ownerOf = (category: CategoryId, categories: Category[]): DepartmentId => categories.find((c) => c.id === category)?.departmentId ?? 'commissioner'

/** Where a report goes if nobody overrides it. Naming a different problem moves it to that problem's owner. */
export const expectedDepartment = (triage: Triage, category: CategoryId | null, categories: Category[]): DepartmentId =>
  category && category !== triage.category?.value ? ownerOf(category, categories) : triage.department.value

/** Which of the AI's answers the person replaced. Answering where the AI could not is not a correction. */
export function corrections(triage: Triage, choices: DraftChoices, categories: Category[]): TriageField[] {
  const changed: TriageField[] = []
  if (triage.category && triage.category.value !== choices.category) changed.push('category')
  if (triage.severity.value !== choices.severity) changed.push('severity')
  if (expectedDepartment(triage, choices.category, categories) !== choices.departmentId) changed.push('department')
  return changed
}

/** Starts from what the AI suggests, keeping anything the person had already changed by hand. */
export function startChoices(triage: Triage, categories: Category[], previous?: { triage: Triage; choices: DraftChoices } | null): DraftChoices {
  const fresh: DraftChoices = { title: triage.title, category: triage.category?.value ?? null, severity: triage.severity.value, departmentId: triage.department.value }
  if (!previous) return fresh
  const mine = previous.choices
  const changed = corrections(previous.triage, mine, categories)
  const byHand = mine.category !== null && mine.category !== previous.triage.category?.value
  const category = byHand ? mine.category : fresh.category
  return {
    title: mine.title === previous.triage.title ? fresh.title : mine.title,
    category,
    severity: changed.includes('severity') ? mine.severity : fresh.severity,
    departmentId: changed.includes('department') ? mine.departmentId : expectedDepartment(triage, category, categories),
  }
}

/** The department follows the problem, unless someone picked a different department on purpose. */
export function withCategory(choices: DraftChoices, category: CategoryId, categories: Category[]): DraftChoices {
  const automatic = !choices.category || choices.departmentId === ownerOf(choices.category, categories)
  return { ...choices, category, departmentId: automatic ? ownerOf(category, categories) : choices.departmentId }
}

export const triageRecord = (triage: Triage, choices: Choices, categories: Category[]): TriageRecord => ({
  category: triage.category?.value ?? null,
  confidence: triage.category?.confidence ?? 0,
  severity: triage.severity.value,
  departmentId: triage.department.value,
  verdict: triage.moderation.verdict,
  corrected: corrections(triage, choices, categories),
})

/** What the browser sends. The server adds the id. */
export type NewReport = Omit<Report, 'id'>

export function composeReport(draft: ReportDraft, choices: Choices, triage: Triage, categories: Category[], authorId: string, now: number): NewReport {
  if (!draft.position || !draft.area) throw new Error('A report needs a location')
  return {
    ...choices,
    title: choices.title.trim(),
    body: draft.body.trim(),
    area: draft.area,
    place: draft.place.trim(),
    position: draft.position,
    media: draft.media,
    status: 'submitted',
    authorId,
    createdAt: now,
    confirmCount: 0,
    // The author follows their own report from the start.
    followerCount: 1,
    history: [{ id: `h-${now}`, status: 'submitted', at: now, by: 'citizen' }],
    triage: triageRecord(triage, choices, categories),
  }
}
