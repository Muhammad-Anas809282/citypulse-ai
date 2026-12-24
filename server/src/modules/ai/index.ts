import type { readComment } from '@/data/ai/moderation'
import type { ReportDraft, Triage } from '@/domain/reporting'
import type { Deps } from '../../core/deps'
import { commentReading, storeRisk } from './readings'
import { checkDraft, keptTriage } from './triage'

/** B8. What other parts of the server ask the AI. The word rules answer when Gemini cannot. */

/** Reads a draft and keeps the answer, so a report can only be made from what was really said. */
export async function readReportFor(deps: Deps, citizenId: string, draft: ReportDraft): Promise<{ triageId: string; triage: Triage }> {
  const { triageId, triage } = await checkDraft(deps, citizenId, draft)
  return { triageId, triage }
}
/** An answer kept earlier for this person, with the draft it was about. Null when it is too old or somebody else's. */
export async function triageById(deps: Deps, citizenId: string, triageId: string): Promise<{ draft: ReportDraft; triage: Triage } | null> {
  const kept = await keptTriage(deps, citizenId, triageId)
  return kept && { draft: kept.draft, triage: kept.triage }
}
/** Reads the danger in a report and stores it as `risk`. Never throws: a report is worth having without it. */
export async function readRiskOf(deps: Deps, reportId: string): Promise<void> {
  try {
    await storeRisk(deps, reportId)
  } catch (error) {
    deps.log({ level: 'error', message: 'The danger in a report was not read', report: reportId, error: (error as Error | null)?.name ?? 'unknown' })
  }
}
/** Null when nothing is wrong with a comment. It only ever asks a person to look. */
export async function readCommentFor(deps: Deps, body: string): Promise<ReturnType<typeof readComment>> {
  return commentReading(deps, body)
}
