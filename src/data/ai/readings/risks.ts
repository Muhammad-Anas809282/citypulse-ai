import type { CitySignal } from '@/domain/city'
import type { RiskReading } from '@/domain/priority'
import type { Report } from '@/domain/types'
import { refuse } from '../../refusing'
import { readRisk } from '../risk'
import type { Answer } from './answer'

type AskRisks = (reports: Report[], signals: CitySignal[]) => Answer<Map<string, RiskReading>>

/** Danger and outlook, by report id. */
export const askRisks: AskRisks = import.meta.env.VITE_DATA_MODE === 'live' ? refuse('risks') : (reports, signals) => new Map(reports.map((r) => [r.id, readRisk(r, signals)]))
