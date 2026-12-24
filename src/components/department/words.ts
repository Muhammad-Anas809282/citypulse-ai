import { CheckCheck, CircleSlash, Clock4, HardHat, Inbox, MessageCircleQuestion, Undo2, UserRoundPlus, type LucideIcon } from 'lucide-react'
import type { DeadlineStep, DeskAlertKind, Slot, Stage } from '@/domain/operations'
import type { FactorId, PriorityBand } from '@/domain/priority'
import { duration } from '@/lib/time'
import type { Tone } from '../ui'

/** The portal's vocabulary. Severity colours are left for danger, so stages only use the quiet ones. */
export const stageText: Record<Stage, { label: string; icon: LucideIcon; tone: Tone }> = {
  new: { label: 'New', icon: Inbox, tone: 'primary' },
  returned: { label: 'Sent back', icon: Undo2, tone: 'info' },
  unassigned: { label: 'Needs an officer', icon: UserRoundPlus, tone: 'primary' },
  planned: { label: 'Crew planned', icon: Clock4, tone: 'neutral' },
  on_site: { label: 'On site', icon: HardHat, tone: 'neutral' },
  waiting: { label: 'Waiting for the citizen', icon: MessageCircleQuestion, tone: 'neutral' },
  closed: { label: 'Closed', icon: CheckCheck, tone: 'success' },
  declined: { label: 'Not accepted', icon: CircleSlash, tone: 'neutral' },
}

export const bandText: Record<PriorityBand, string> = { now: 'Act now', today: 'Deal with it today', week: 'Plan it this week', free: 'When there is time' }
export const factorText: Record<FactorId, string> = { severity: 'How serious', people: 'People affected', waiting: 'Time used', danger: 'Danger in the words', outlook: 'Getting worse', returned: 'Sent back' }
export const deadlineText: Record<DeadlineStep, string> = { late: 'Past target', 'four-hours': 'Next 4 hours', day: 'Within a day', 'three-days': 'Within 3 days', later: 'Later' }

export const alertIcon: Record<DeskAlertKind, LucideIcon> = { new: Inbox, returned: Undo2, agreed: CheckCheck, late: Clock4 }
export const alertTitle: Record<DeskAlertKind, string> = { new: 'New report', returned: 'A citizen sent work back', agreed: 'A citizen confirmed a repair', late: 'A report went past its target' }

const clock = (at: number) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
export const slotText: Record<Slot['id'], (at: number) => string> = {
  now: () => 'As soon as possible',
  soon: (at) => `By ${clock(at)}`,
  evening: (at) => `This evening, ${clock(at)}`,
  tomorrow: (at) => `Tomorrow, ${clock(at)}`,
}

/** "Today at 18:00", "Tomorrow at 09:00", "Mon 28 Dec at 09:00". */
export function visitText(at: number, now: number): string {
  const day = (n: number) => new Date(n).toDateString()
  const name = day(at) === day(now) ? 'Today' : day(at) === day(now + 86_400_000) ? 'Tomorrow' : new Date(at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  return `${name} at ${clock(at)}`
}

export const lateText = (ms: number) => `${duration(ms)} late`
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
