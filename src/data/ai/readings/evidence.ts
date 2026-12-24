import type { MediaAsset, Report } from '@/domain/types'
import { refuse } from '../../refusing'
import { readEvidence, type EvidenceReading } from '../evidence'
import type { Answer } from './answer'

export type { EvidenceReading }
type AskEvidence = (report: Report, proof: MediaAsset[]) => Answer<EvidenceReading | null>

/** A repair photo beside the citizen's. Null when there is nothing to compare. */
export const askEvidence: AskEvidence = import.meta.env.VITE_DATA_MODE === 'live' ? refuse('evidence') : readEvidence
