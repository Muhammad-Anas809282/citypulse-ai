import type { ReportDraft, Triage } from '@/domain/reporting'
import type { Category } from '@/domain/types'
import { refuse } from '../../refusing'
import { readReport } from '../triage'
import type { Answer } from './answer'

type AskDraft = (draft: ReportDraft, categories: Category[]) => Answer<Triage>

/** One quick reading of a draft that nobody has sent. The wizard uses `triageService`, which shows its steps. */
export const askDraft: AskDraft = import.meta.env.VITE_DATA_MODE === 'live' ? refuse('draft') : (draft, categories) => readReport({ draft, categories, reports: [] })
