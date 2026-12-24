import type { JobRecord, Span } from '@/domain/performance'
import { refuse } from '../../refusing'
import { readPerformance, type Finding } from '../performance'
import type { Answer } from './answer'

type AskFindings = (records: JobRecord[], span: Span, before: Span, zones: { id: string; name: string }[]) => Answer<Finding[]>

/** What stands out in a department's figures. */
export const askFindings: AskFindings = import.meta.env.VITE_DATA_MODE === 'live' ? refuse('findings') : readPerformance
