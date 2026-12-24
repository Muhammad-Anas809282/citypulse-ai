import type { MediaAsset, Report } from '@/domain/types'
import { http } from '../../live/http'
import { readEvidence, type EvidenceReading } from '../evidence'
import type { Answer } from './answer'

export type { EvidenceReading }
type AskEvidence = (report: Report, proof: MediaAsset[]) => Answer<EvidenceReading | null>

/** The server has the citizen's photo already, and looks up the new one by its key. */
const onServer: AskEvidence = async (report, proof) => {
  const keys = proof.flatMap((m) => (m.source === 'upload' ? [m.fileKey] : []))
  return keys.length ? (await http.post<{ reading: EvidenceReading | null }>('/ai/evidence', { reportId: report.id, proof: keys })).reading : null
}

/** A repair photo beside the citizen's. Null when there is nothing to compare. */
export const askEvidence: AskEvidence = import.meta.env.VITE_DATA_MODE === 'live' ? onServer : readEvidence
