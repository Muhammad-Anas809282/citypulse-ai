import { randomUUID } from 'node:crypto'
import type { ClientSession } from 'mongodb'
import { wantsNotification } from '@/domain/community'
import type { Message } from '@/domain/messages'
import type { NotificationKind } from '@/domain/types'
import { out } from './db'
import { room, type Deps } from './deps'
import type { NotificationDoc } from './docs'
import { currentPlatform } from './platform'

type Later = (then: () => void | Promise<void>) => void
type About = { reportId?: string; commuteId?: string; area?: string }

/** Tells citizens something, unless they or an administrator switched that kind off. Goes out live once it is saved. */
export async function tell(deps: Deps, session: ClientSession | undefined, later: Later, recipientIds: string[], kind: NotificationKind, { title, body }: Message, about: About = {}): Promise<string[]> {
  const { settings: { alerts } } = await currentPlatform(deps, session)
  if ((kind === 'commute' && !alerts.commute) || (kind === 'area_alert' && !alerts.area) || (['status', 'official', 'milestone'].includes(kind) && !alerts.status)) return []
  const people = await deps.on('citizens').find({ _id: { $in: [...new Set(recipientIds)] } }, { session, projection: { alerts: 1 } }).toArray()
  const made = people.filter((p) => wantsNotification(p.alerts, kind)).map((p): NotificationDoc => ({ _id: randomUUID(), recipientId: p._id, kind, title, body, ...about, createdAt: deps.now(), read: false }))
  if (!made.length) return []
  await deps.on('notifications').insertMany(made, { session })
  later(() => { for (const n of made) deps.publish(room.citizen(n.recipientId), { type: 'notification', notification: out(n) }) })
  return made.map((n) => n.recipientId)
}

export const followersOf = async (deps: Deps, reportId: string, session?: ClientSession) =>
  (await deps.on('engagements').find({ action: 'follow', targetId: reportId }, { session, projection: { citizenId: 1 } }).toArray()).map((e) => e.citizenId)
