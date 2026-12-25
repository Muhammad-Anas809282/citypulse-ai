import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { upgradeSnapshot } from '@/data/community'
import { cityData, type EngagementAction, type ProfileChanges } from '@/data/source'
import { emptyEngagement, isPublic, mayAnswer, newCitizen, wantsNotification } from '@/domain/community'
import { mayHandle } from '@/domain/operations'
import { isLive } from '@/lib/mode'
import { isSuspended } from '@/domain/platform'
import { askWhenUnsure, type NewReport } from '@/domain/reporting'
import type { CategoryId, Citizen, Comment, CommunityEvent, CommunitySnapshot, Engagement, Report, Severity, StatusEvent, Suspension } from '@/domain/types'
import { adminNow, officialNow } from './directory'
import { useDraft } from './draft'
import { noteLoss, reasonOf, serverSide } from './keep'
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
  /** Discards every local change and loads the original demo data again. A live build loads what the server has. */
  reload: () => Promise<void>
  /** Loads again quietly, after something was missed. */
  refresh: () => Promise<void>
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

/** The reading a report is made from. The server kept it, and `composeReport` does not know about it. */
const withReading = (report: NewReport): NewReport => ({ ...report, triageId: (useDraft.getState().triage as { triageId?: string } | null)?.triageId }) as NewReport
/** The server no longer has that reading, so the draft goes back to the check. Everything the person wrote stays. */
const checkAgain = (error: unknown): never => {
  noteLoss(error)
  if ((error as { code?: string } | null)?.code === 'check_again') useDraft.setState({ checkedKey: null })
  throw error
}

export const useCommunity = create<CommunityState>()(
  persist(
    (set, get) => {
      /** Shows the change at once, then undoes it if the server refuses. */
      const commit = (undo: () => void, send: Promise<void>) => {
        send.catch((error: unknown) => {
          undo()
          noteLoss(error)
          toast.error('That did not save', reasonOf(error, 'Check your connection and try again.'))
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

      /** How often the server has told the totals of a report. Its totals already hold everyone's part. */
      const told = new Map<string, number>()
      /** Takes back a toggle that was refused. If newer totals came in the meantime, they never held it. */
      const undoToggle = (accountId: string, action: EngagementAction, targetId: string, on: boolean) => {
        const before = told.get(targetId)
        return () => {
          const { confirmCount, followerCount } = get().reports.find((r) => r.id === targetId) ?? {}
          applyToggle(accountId, action, targetId, !on)
          if (told.get(targetId) !== before && confirmCount !== undefined && followerCount !== undefined) applyCounts(targetId, confirmCount, followerCount)
        }
      }
      const applyCounts = (reportId: string, confirmCount: number, followerCount: number) =>
        set((s) => ({ reports: s.reports.map((r) => (r.id === reportId ? { ...r, confirmCount, followerCount } : r)) }))

      /** A live comment can also be news about one that is here already: deleted, put back, or removed. */
      const applyComment = (comment: Comment, people: Citizen[] = []) => {
        const mine = viewerIdOf(useSession.getState())
        set((s) => ({
          comments: s.comments.some((c) => c.id === comment.id)
            // Others do not get the words of a deleted comment. Its author keeps them, to be able to change their mind.
            ? s.comments.map((c) => (c.id === comment.id ? { ...c, deleted: comment.deleted, removed: comment.removed, helpfulCount: comment.helpfulCount, body: c.authorId === mine ? c.body : comment.body } : c))
            : [...s.comments, comment],
          citizens: [...s.citizens, ...people.filter((p) => !s.citizens.some((c) => c.id === p.id))],
        }))
      }

      /** Steps a moderator took here that the server has not named yet. Its own copy takes their place. */
      const unnamed = new Set<string>()
      const settleStep = (reportId: string, event: StatusEvent) => {
        const mine = get().reports.find((r) => r.id === reportId)?.history.find((h) => unnamed.has(h.id) && h.status === event.status && h.by === event.by)
        if (!mine) return false
        unnamed.delete(mine.id)
        set((s) => ({ reports: s.reports.map((r) => (r.id === reportId ? { ...r, history: r.history.map((h) => (h.id === mine.id ? event : h)) } : r)) }))
        return true
      }

      const applyStatus = (reportId: string, event: StatusEvent) =>
        set((s) => ({ reports: s.reports.map((r) => (r.id === reportId && !r.history.some((h) => h.id === event.id) ? { ...r, status: event.status, departmentId: event.passedTo ?? r.departmentId, history: [...r.history, event] } : r)) }))
      const followersOf = (reportId: string) => Object.keys(get().engagement).filter((id) => get().engagement[id]!.followed.includes(reportId))

      const paused = (id: string) => isSuspended(get().citizens.find((c) => c.id === id), Date.now())

      let turn = 0
      const fetchAll = async () => {
        const mine = ++turn
        set({ status: 'loading' })
        try {
          const all = await cityData.loadCommunity()
          // Someone else signed in while this was on its way. Their own answer is coming.
          if (!isLive || mine === turn) set({ ...all, status: 'ready' })
        } catch {
          if (!isLive || mine === turn) set({ status: 'error' })
        }
      }
      /** Loads again without a skeleton. What is on screen stays until the new answer is here, or for good if none comes. */
      const refresh = async () => {
        if (get().status !== 'ready') return fetchAll()
        const mine = ++turn
        const all = await cityData.loadCommunity().catch(() => null)
        if (all && mine === turn) set(all)
      }

      return {
        ...empty,
        status: 'idle',
        load: async () => {
          if (get().status === 'idle' || get().status === 'error') await fetchAll()
        },
        reload: fetchAll,
        refresh,

        toggle: (action, targetId) => {
          const accountId = viewerIdOf(useSession.getState())
          if (!accountId || paused(accountId)) return
          const on = !(get().engagement[accountId] ?? emptyEngagement)[listFor[action]].includes(targetId)
          // Before anything is sent: the answer can be faster than the rest of this press.
          const undo = undoToggle(accountId, action, targetId, on)
          applyToggle(accountId, action, targetId, on)
          const report = get().reports.find((r) => r.id === targetId)
          const send = action === 'follow' && on && report ? cityData.followReport(accountId, report) : cityData.setEngagement(accountId, action, targetId, on)
          commit(undo, send)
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
          const sent = askWhenUnsure(draft, settings.sure)
          const report = await (isLive ? cityData.submitReport(withReading(sent)).catch(checkAgain) : cityData.submitReport(sent))
          set((s) => {
            const mine = s.engagement[report.authorId] ?? emptyEngagement
            return {
              // The live line may have been faster, and may already know more about it.
              reports: isLive && s.reports.some((r) => r.id === report.id) ? s.reports : [report, ...s.reports],
              engagement: { ...s.engagement, [report.authorId]: { ...mine, followed: [report.id, ...mine.followed.filter((id) => id !== report.id)] } },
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
          unnamed.add(event.id)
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
          if (!adminNow()) return null
          // A server has more people than this browser was given. It decides about them too, and the list is read again afterwards.
          if (!before) return isLive ? () => undefined : null
          const put = (value: Suspension | undefined) => set((s) => ({ citizens: s.citizens.map((c) => (c.id === citizenId ? { ...c, suspension: value } : c)) }))
          put(suspension)
          return () => put(before.suspension)
        },

        receive: (event) => {
          if (event.type === 'counts') {
            told.set(event.reportId, (told.get(event.reportId) ?? 0) + 1)
            return applyCounts(event.reportId, event.confirmCount, event.followerCount)
          }
          if (event.type === 'report') {
            return set((s) => (s.reports.some((r) => r.id === event.report.id) ? s : {
              reports: [event.report, ...s.reports],
              citizens: [...s.citizens, ...event.people.filter((p) => !s.citizens.some((c) => c.id === p.id))],
            }))
          }
          if (!['status', 'confirmed', 'comment', 'notification'].includes(event.type)) return
          if (event.type === 'status') return isLive && settleStep(event.reportId, event.event) ? undefined : applyStatus(event.reportId, event.event)
          if (event.type === 'confirmed') return applyToggle(event.citizenId, 'confirm', event.reportId, true)
          if (event.type === 'comment') {
            // The server sends whoever wrote it along, because a newcomer is not known here yet.
            if (isLive) return applyComment(event.comment, (event as { people?: Citizen[] }).people)
            if (get().comments.some((c) => c.id === event.comment.id)) return
            set((s) => ({ comments: [...s.comments, event.comment] }))
            return
          }
          if (event.type !== 'notification') return
          const { notification } = event
          if (isLive) {
            // The server has already looked at what this person wants to hear, and only sends what is theirs.
            if (get().notifications.some((n) => n.id === notification.id)) return
            set((s) => ({ notifications: [...s.notifications, notification] }))
            return toast.info(notification.title, notification.body)
          }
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
      ...serverSide,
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
