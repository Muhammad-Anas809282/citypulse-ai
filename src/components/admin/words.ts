import { Building2, HardHat, ShieldAlert, SlidersHorizontal, Users, type LucideIcon } from 'lucide-react'
import type { AuditArea } from '@/domain/audit'
import type { ModerationCase, StaffCheckId } from '@/domain/platform'
import type { FlagReason } from '@/domain/types'

/** The administration's vocabulary. */
export const caseTitle: Record<ModerationCase['kind'], string> = { held: 'A report is held', report: 'Someone questions a report', comment: 'A comment to check' }
export const caseTag: Record<ModerationCase['kind'], string> = { held: 'Held', report: 'Report', comment: 'Comment' }

/** What the AI or a neighbour thought was wrong. */
export const flagText: Record<FlagReason, string> = {
  unclear: 'The AI could not tell what the problem is',
  unsure: 'The AI was not sure this is a city problem',
  insult: 'It may insult someone',
  selling: 'It looks like an advert',
  private: 'It may show private details',
  false: 'Someone says it is not true',
  other: 'Someone asked for a look',
}

export const areaText: Record<AuditArea, { label: string; icon: LucideIcon }> = {
  moderation: { label: 'Moderation', icon: ShieldAlert },
  people: { label: 'People', icon: Users },
  departments: { label: 'Departments', icon: Building2 },
  platform: { label: 'Rules and settings', icon: SlidersHorizontal },
  work: { label: 'Department work', icon: HardHat },
}

export const checkText: Record<StaffCheckId, string> = { roster: 'Staff list', name: 'Name', email: 'Email', unused: 'Staff number' }
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`
export const percent = (share: number | null) => (share === null ? 'None yet' : `${Math.round(share * 100)}%`)
