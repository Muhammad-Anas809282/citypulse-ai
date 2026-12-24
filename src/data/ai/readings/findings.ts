import type { JobRecord, Span } from '@/domain/performance'
import { http } from '../../live/http'
import { readPerformance, type Finding } from '../performance'
import type { Answer } from './answer'

type AskFindings = (records: JobRecord[], span: Span, before: Span, zones: { id: string; name: string }[]) => Answer<Finding[]>

/** The server counts its own rows of this desk. Zones are only compared when all of them are on show, so without them it is one zone's figures. */
const onServer: AskFindings = async (records, span, before, zones) =>
  records.length ? (await http.post<{ findings: Finding[] }>('/ai/findings', { span, before, zoneId: zones.length ? null : records[0]!.zoneId || null })).findings : []

/** What stands out in a department's figures. */
export const askFindings: AskFindings = import.meta.env.VITE_DATA_MODE === 'live' ? onServer : readPerformance
