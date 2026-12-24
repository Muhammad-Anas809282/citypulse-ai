import type { CitySignal } from '@/domain/city'
import type { RiskReading } from '@/domain/priority'
import type { Report } from '@/domain/types'
import { http } from '../../live/http'
import { readRisk } from '../risk'
import type { Answer } from './answer'

type AskRisks = (reports: Report[], signals: CitySignal[]) => Answer<Map<string, RiskReading>>

/**
 * How dangerous a report is, is work for the people who sort the queue. So a desk and an administrator each ask
 * at a door of their own, and a page for visitors shows none. The address says who is looking; the server checks it.
 */
const onServer: AskRisks = async () => {
  const [, part] = window.location.pathname.split('/')
  const door = part === 'department' ? '/desk' : part === 'admin' ? '/admin/risks' : null
  return new Map(door ? Object.entries((await http.get<{ risks: Record<string, RiskReading> }>(door)).risks) : [])
}

/** Danger and outlook, by report id. */
export const askRisks: AskRisks = import.meta.env.VITE_DATA_MODE === 'live' ? onServer : (reports, signals) => new Map(reports.map((r) => [r.id, readRisk(r, signals)]))
