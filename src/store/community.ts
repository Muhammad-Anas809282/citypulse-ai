import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { upgradeSnapshot } from '@/data/community'
import { cityData, type EngagementAction, type ProfileChanges } from '@/data/source'
import { emptyEngagement, isPublic, mayAnswer, newCitizen, wantsNotification } from '@/domain/community'
import { mayHandle } from '@/domain/operations'
import { isSuspended } from '@/domain/platform'
import { askWhenUnsure, type NewReport } from '@/domain/reporting'
import type { CategoryId, Citizen, Comment, CommunityEvent, CommunitySnapshot, Engagement, Report, Severity, StatusEvent, Suspension } from '@/domain/types'
import { adminNow, officialNow } from './directory'
import { usePlatform } from './platform'
import { useSession, viewerIdOf } from './session'
import { toast } from './toast'

type Status = 'idle' | 'loading' | 'ready' | 'error'
/** What a department decides about a report. */
export type Move = Pick<StatusEvent, 'status' | 'note' | 'media' | 'passedTo'>
/** What a moderator decides about a report. */
export type Judgement = Pick<StatusEvent, 'status' | 'note' | 'passedTo'> & { category?: CategoryId; severity?: Severity }

interface CommunityState extends CommunitySnapshot {
  status: Status
  load: () => Promise<void>
  /** Discards every local change and loads the original demo data again. */
  reload: () => Promise<void>
  toggle: (action: EngagementAction, targetId: string) => void
  addComment: (reportId: string, body: string, parentId?: string) => void
  setCommentDeleted: (commentId: string, deleted: boolean) => void
  /** Resolves with the new account, or rejects so the form can try again. */
  createCitizen: (name: string) => Promise<Citizen>
  updateCitizen: (id: string, changes: ProfileChanges) => void
  setRead: (notificationIds: string[], read: boolean) => void
  /** Resolves with the new report, or rejects so the form can keep what was written. */
  submitReport: (report: NewReport) => Promise<Report>
  /** Agree that a resolved report is fixed, or send it back with a reason. */
  answerResolution: (reportId: string, fixed: boolean, note?: string) => void
  /** The signed-in official moves a report of their own department. False when that is not allowed. */
  moveReport: (reportId: string, move: Move) => boolean
  /** The signed-in official's public word on a report. */
  postUpdate: (reportId: string, body: string) => void
  /** The signed-in administrator's part. Each returns a function that undoes it, or null when it is not allowed. */
  judgeReport: (reportId: string, judgement: Judgement) => (() => void) | null
  setCommentRemoved: (commentId: string, removed: boolean) => (() => void) | null
  setSuspension: (citizenId: string, suspension: Suspension | undefined) => (() => void) | null
  receive: (event: CommunityEvent) => void
}

const empty: CommunitySnapshot = { citizens: [], reports: [], comments: [], engagement: {}, notifications: [] }

const listFor: Record<EngagementAction, keyof Engagement> = { confirm: 'confirmed', save: 'saved', follow: 'followed', helpful: 'helpful' }

const bump = <T extends { id: string }>(items: T[], id: string, field: keyof T, by: number): T[] =>
  items.map((item) => (item.id === id ? { ...item, [field]: (item[field] as number) + by } : item))

export const useCommunity = create<CommunityState>()(
  persist(
    (set, get) => {
      /** Shows the change at once, then undoes it if the server refuses. */
      const commit = (undo: () => void, send: Promise<void>) => {
        send.catch(() => {
          undo()
          toast.error('That did not save', 'Check your connection and try again.')
        })
      }

      const applyToggle = (accountId: string, action: EngagementAction, targetId: string, on: boolean) =>
        set((s) => {
          const mine = s.engagement[accountId] ?? emptyEngagement
          const key = listFor[action]
          if (mine[key].includes(targetId) === on) return s
          const list = on ? [targetId, ...mine[key]] : mine[key].filter((id) => id !== targetId)
          const by = on ? 1 : -1
          return {
            engagement: { ...s.engagement, [accountId]: { ...mine, [key]: list } },
            reports: action === 'confirm' ? bump(s.reports, targetId, 'confirmCount', by) : action === 'follow' ? bump(s.reports, targetId, 'followerCount', by) : s.reports,
            comments: action === 'helpful' ? bump(s.comments, targetId, 'helpfulCount', by) : s.comments,
          }
        })

      const applyStatus = (reportId: string, event: StatusEvent) =>
        set((s) => ({ reports: s.reports.map((r) => (r.id === reportId && !r.history.some((h) => h.id === event.id) ? { ...r, status: event.status, departmentId: event.passedTo ?? r.departmentId, history: [...r.history, event] } : r)) }))
      const followersOf = (reportId: string) => Object.keys(get().engagement).filter((id) => get().engagement[id]!.followed.includes(reportId))

      const paused = (id: string) => isSuspended(get().citizens.find((c) => c.id === id), Date.now())

      const fetchAll = async () => {
        set({ status: 'loading' })
        try {
          set({ ...(await cityData.loadCommunity()), status: 'ready' })
        } catch {
          set({ status: 'error' })
        }
      }

      return {
        ...empty,
        status: 'idle',
        load: async () => {
          if (get().status === 'idle' || get().status === 'error') await fetchAll()
        },
        reload: fetchAll,

        toggle: (action, targetId) => {
          const accountId = viewerIdOf(useSession.getState())
          if (!accountId || paused(accountId)) return
          const on = !(get().engagement[accountId] ?? emptyEngagement)[listFor[action]].includes(targetId)
          applyToggle(accountId, action, targetId, on)
          const report = get().reports.find((r) => r.id === targetId)
          const send = action === 'follow' && on && report ? cityData.followReport(accountId, report) : cityData.setEngagement(accountId, action, targetId, on)
          commit(() => applyToggle(accountId, action, targetId, !on), send)
        },

        addComment: (reportId, body, parentId) => {
          const authorId = viewerIdOf(useSession.getState())
          const report = get().reports.find((r) => r.id === reportId)
          if (!authorId || !report || paused(authorId)) return
          const comment: Comment = { id: crypto.randomUUID(), reportId, authorId, parentId, body: body.trim(), createdAt: Date.now(), helpfulCount: 0 }
          set((s) => ({ comments: [...s.comments, comment] }))
          commit(() => set((s) => ({ comments: s.comments.filter((c) => c.id !== comment.id) })), cityData.addComment(comment, report))
        },

        setCommentDeleted: (commentId, deleted) => {
          const mark = (value: boolean) => set((s) => ({ comments: s.comments.map((c) => (c.id === commentId ? { ...c, deleted: value } : c)) }))
          mark(deleted)
          commit(() => mark(!deleted), deleted ? cityData.removeComment(commentId) : cityData.restoreComment(commentId))
        },

        createCitizen: async (name) => {
          const { citizen, notifications } = await cityData.createCitizen(newCitizen(name.trim(), Date.now()))
          set((s) => ({ citizens: [...s.citizens, citizen], notifications: [...s.notifications, ...notifications] }))
          return citizen
        },
        updateCitizen: (id, changes) => {
          const before = get().citizens.find((c) => c.id === id)
          if (!before) return
          const put = (values: ProfileChanges) => set((s) => ({ citizens: s.citizens.map((c) => (c.id === id ? { ...c, ...values } : c)) }))
          put(changes)
          // Only what this change touched goes back, so a later one that did save is kept.
          const old = Object.fromEntries(Object.keys(changes).map((k) => [k, before[k as keyof ProfileChanges]])) as ProfileChanges
          commit(() => put(old), cityData.saveProfile(id, changes))
        },

        setRead: (ids, read) => {
          const changed = get().notifications.filter((n) => ids.includes(n.id) && n.read !== read).map((n) => n.id)
          if (!changed.length) return
          const mark = (value: boolean) => set((s) => ({ notifications: s.notifications.map((n) => (changed.includes(n.id) ? { ...n, read: value } : n)) }))
          mark(read)
          commit(() => mark(!read), cityData.markRead(changed, read))
        },

        submitReport: async (draft) => {
          const { settings } = usePlatform.getState()
          if (paused(draft.authorId) || !settings.newReports) throw new Error('This account cannot send reports right now')
          const report = await cityData.submitReport(askWhenUnsure(draft, settings.sure))
          set((s) => {
            const mine = s.engagement[report.authorId] ?? emptyEngagement
            return {
              reports: [report, ...s.reports],
              engagement: { ...s.engagement, [report.authorId]: { ...mine, followed: [report.id, ...mine.followed] } },
            }
          })
          return report
        },

        answerResolution: (reportId, fixed, note) => {
          const report = get().reports.find((r) => r.id === reportId)
          if (!report || !mayAnswer(report, viewerIdOf(useSession.getState()))) return
          const event: StatusEvent = { id: crypto.randomUUID(), status: fixed ? 'confirmed' : 'assigned', at: Date.now(), by: 'citizen', note: note?.trim() || undefined }
          applyStatus(reportId, event)
          commit(() => set((s) => ({ reports: s.reports.map((r) => (r.id === reportId ? report : r)) })), cityData.answerResolution(report, event))
        },

        moveReport: (reportId, { status, note, media, passedTo }) => {
          const official = officialNow()
          const report = get().reports.find((r) => r.id === reportId)
          if (!official || !report || !mayHandle(report, official.departmentId, { status, passedTo })) return false
          const event: StatusEvent = { id: crypto.randomUUID(), status, at: Date.now(), by: report.departmentId, note: note?.trim() || undefined, media, passedTo }
          applyStatus(reportId, event)
          commit(() => set((s) => ({ reports: s.reports.map((r) => (r.id === reportId ? report : r)) })), cityData.moveReport(report, event, followersOf(reportId)))
          return true
        },
        postUpdate: (reportId, body) => {
          const official = officialNow()
          const report = get().reports.find((r) => r.id === reportId)
          if (!official || !report || official.departmentId !== report.departmentId) return
          const comment: Comment = { id: crypto.randomUUID(), reportId, authorId: report.departmentId, official: true, body: body.trim(), createdAt: Date.now(), helpfulCount: 0 }
          set((s) => ({ comments: [...s.comments, comment] }))
          commit(() => set((s) => ({ comments: s.comments.filter((c) => c.id !== comment.id) })), cityData.postUpdate(comment, report, followersOf(reportId)))
        },

        judgeReport: (reportId, { status, note, passedTo, category, severity }) => {
          const before = get().reports.find((r) => r.id === reportId)
          if (!adminNow() || !before) return null
          const to = passedTo && passedTo !== before.departmentId ? passedTo : undefined
          const event: StatusEvent = { id: crypto.randomUUID(), status, at: Date.now(), by: 'moderator', note: note?.trim() || undefined, passedTo: to }
          set((s) => ({ reports: s.reports.map((r) => (r.id === reportId ? { ...r, status, category: category ?? r.category, severity: severity ?? r.severity, departmentId: to ?? r.departmentId, history: [...r.history, event] } : r)) }))
          return () => set((s) => ({ reports: s.reports.map((r) => (r.id === reportId ? before : r)) }))
        },
        setCommentRemoved: (commentId, removed) => {
          if (!adminNow()) return null
          const put = (value: boolean) => set((s) => ({ comments: s.comments.map((c) => (c.id === commentId ? { ...c, removed: value } : c)) }))
          put(removed)
          return () => put(!removed)
        },
        setSuspension: (citizenId, suspension) => {
          const before = get().citizens.find((c) => c.id === citizenId)
          if (!adminNow() || !before) return null
          const put = (value: Suspension | undefined) => set((s) => ({ citizens: s.citizens.map((c) => (c.id === citizenId ? { ...c, suspension: value } : c)) }))
          put(suspension)
          return () => put(before.suspension)
        },

        receive: (event) => {
          if (event.type === 'counts') return set((s) => ({ reports: s.reports.map((r) => (r.id === event.reportId ? { ...r, confirmCount: event.confirmCount, followerCount: event.followerCount } : r)) }))
          if (event.type === 'report') {
            return set((s) => (s.reports.some((r) => r.id === event.report.id) ? s : {
              reports: [event.report, ...s.reports],
              citizens: [...s.citizens, ...event.people.filter((p) => !s.citizens.some((c) => c.id === p.id))],
            }))
          }
          if (!['status', 'confirmed', 'comment', 'notification'].includes(event.type)) return
          if (event.type === 'status') return applyStatus(event.reportId, event.event)
          if (event.type === 'confirmed') return applyToggle(event.citizenId, 'confirm', event.reportId, true)
          if (event.type === 'comment') {
            if (get().comments.some((c) => c.id === event.comment.id)) return
            set((s) => ({ comments: [...s.comments, event.comment] }))
            return
          }
          if (event.type !== 'notification') return
          const { notification } = event
          const recipient = get().citizens.find((c) => c.id === notification.recipientId)
          if (!recipient || !wantsNotification(recipient.alerts, notification.kind)) return
          const { alerts } = usePlatform.getState().settings
          const { kind } = notification
          if ((kind === 'commute' && !alerts.commute) || (kind === 'area_alert' && !alerts.area) || (['status', 'official', 'milestone'].includes(kind) && !alerts.status)) return
          set((s) => ({ notifications: [...s.notifications, notification] }))
          if (notification.recipientId === viewerIdOf(useSession.getState())) toast.info(notification.title, notification.body)
        },
      }
    },
    {
      name: 'citypulse.community',
      version: 6,
      migrate: (saved, version) => {
        const state = saved as CommunitySnapshot & { status: 'idle' | 'ready' }
        return version < 6 && state.status === 'ready' ? { ...state, ...upgradeSnapshot(state, Date.now()) } : state
      },
      partialize: ({ status, citizens, reports, comments, engagement, notifications }) => ({
        citizens, reports, comments, engagement, notifications, status: status === 'ready' ? ('ready' as const) : ('idle' as const),
      }),
    },
  ),
)

/** The signed-in citizen's own record, or null for guests, officials and administrators. */
export function useViewer(): Citizen | null {
  const viewerId = useSession(viewerIdOf)
  return useCommunity((s) => s.citizens.find((c) => c.id === viewerId) ?? null)
}

export function useEngagement(): Engagement {
  const viewerId = useSession(viewerIdOf)
  return useCommunity((s) => (viewerId ? s.engagement[viewerId] : undefined) ?? emptyEngagement)
}

export function useUnreadCount(): number {
  const viewerId = useSession(viewerIdOf)
  return useCommunity((s) => s.notifications.reduce((n, x) => n + Number(x.recipientId === viewerId && !x.read), 0))
}

let shown: { reports: Report[]; viewerId: string | null; list: Report[] } | null = null
/** The reports everyone may see, plus your own that a moderator has not read yet. Same list until something changes. */
export function publicReports(reports: Report[], viewerId: string | null): Report[] {
  if (shown?.reports !== reports || shown.viewerId !== viewerId) shown = { reports, viewerId, list: reports.filter((r) => isPublic(r, viewerId)) }
  return shown.list
}
export function usePublicReports(): Report[] {
  const viewerId = useSession(viewerIdOf)
  return useCommunity((s) => publicReports(s.reports, viewerId))
}
