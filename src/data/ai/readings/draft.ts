import type { ReportDraft, Triage } from '@/domain/reporting'
import type { Category } from '@/domain/types'
import { http } from '../../live/http'
import { readReport } from '../triage'
import type { Answer } from './answer'

type AskDraft = (draft: ReportDraft, categories: Category[]) => Answer<Triage>

// Only words are sent: this reads for the public page, where nobody has signed in and no photo has been uploaded.
const onServer: AskDraft = async ({ body, area, place }) => (await http.post<{ triage: Triage }>('/ai/draft', { body, area, place })).triage

/** One quick reading of a draft that nobody has sent. The wizard uses `triageService`, which shows its steps. */
export const askDraft: AskDraft = import.meta.env.VITE_DATA_MODE === 'live' ? onServer : (draft, categories) => readReport({ draft, categories, reports: [] })
