import type { readComment } from '@/data/ai/moderation'
import type { ReportDraft, Triage } from '@/domain/reporting'
import type { Deps } from '../../core/deps'

/** B8. What other parts of the server ask the AI. The word rules answer when Gemini cannot. */

/** Reads a draft and keeps the answer, so a report can only be made from what was really said. */
export async function readReportFor(_deps: Deps, _citizenId: string, _draft: ReportDraft): Promise<{ triageId: string; triage: Triage }> {
  throw new Error('B8 has not built this yet')
}
/** An answer kept earlier for this person, with the draft it was about. Null when it is too old or somebody else's. */
export async function triageById(_deps: Deps, _citizenId: string, _triageId: string): Promise<{ draft: ReportDraft; triage: Triage } | null> {
  throw new Error('B8 has not built this yet')
}
/** Reads the danger in a report and stores it as `risk`. Never throws: a report is worth having without it. */
export async function readRiskOf(_deps: Deps, _reportId: string): Promise<void> {}
/** Null when nothing is wrong with a comment. It only ever asks a person to look. */
export async function readCommentFor(_deps: Deps, _body: string): Promise<ReturnType<typeof readComment>> {
  return null
}
