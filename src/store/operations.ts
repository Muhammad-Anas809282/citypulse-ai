import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { checklists } from '@/config/work'
import type { OperationsSnapshot } from '@/data/operations'
import { cityData } from '@/data/source'
import { newOrder, orderFor, stageOf, type WorkNote, type WorkOrder } from '@/domain/operations'
import type { JobRecord } from '@/domain/performance'
import type { CommunityEvent, DepartmentId, MediaAsset, Report } from '@/domain/types'
import { isLive } from '@/lib/mode'
import { useCommunity } from './community'
import { officialNow } from './directory'
import { noteLoss, reasonOf, serverSide } from './keep'
import { toast } from './toast'

/** Who goes, when, and what they are told. */
export interface Plan {
  officerId: string
  plannedFor: number
  instructions: string
}

interface OperationsState extends OperationsSnapshot {
  status: 'idle' | 'ready' | 'error'
  /** Past jobs. Loaded once per visit and never saved. */
  history: JobRecord[]
  /** The past has been asked for and has answered. It may still be empty. */
  pastLoaded: boolean
  /** When each department's desk last looked at its alerts. */
  seen: Partial<Record<DepartmentId, number>>
  load: () => Promise<void>
  reload: () => Promise<void>
  loadHistory: () => Promise<void>
  /** Takes a new report on. Without a plan it waits for an officer. */
  accept: (reportId: string, note: string, plan?: Plan) => boolean
  /** Sends an officer, or changes who goes and when. */
  plan: (reportId: string, plan: Plan) => void
  start: (reportId: string, note: string) => boolean
  tick: (reportId: string, step: string, on: boolean) => void
  /** Adds a line to the log. A shared line is also posted on the public report. */
  write: (reportId: string, body: string, shared: boolean) => void
  finish: (reportId: string, note: string, proof: MediaAsset[]) => boolean
  remind: (reportId: string) => void
  setShift: (officerId: string, onShift: boolean) => void
  markSeen: (departmentId: DepartmentId) => void
  receive: (event: CommunityEvent) => void
}

const reportOf = (id: string) => useCommunity.getState().reports.find((r) => r.id === id)
const line = (by: string, body: string, shared = false): WorkNote => ({ id: crypto.randomUUID(), at: Date.now(), by, body, shared })

/** A department's officers and work orders. What the public sees lives in the community store. */
export const useOperations = create<OperationsState>()(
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
      /** Changes one work order, making it first if the report has none yet. */
      const change = (report: Report, edit: (order: WorkOrder) => Partial<WorkOrder>) => {
        const before = get().orders[report.id]
        const current = orderFor(report, get().orders) ?? newOrder(report, Date.now())
        const order = { ...current, ...edit(current) }
        set((s) => ({ orders: { ...s.orders, [report.id]: order } }))
        commit(() => set((s) => {
          const { [report.id]: _, ...rest } = s.orders
          return { orders: before ? { ...rest, [report.id]: before } : rest }
        }), cityData.saveOrder(order))
      }
      /** The report, if the person at the desk may work on it. */
      const mine = (reportId: string) => {
        const official = officialNow()
        const report = reportOf(reportId)
        return official && report?.departmentId === official.departmentId ? { official, report } : null
      }
      const officerName = (id: string) => get().officers.find((o) => o.id === id)?.name ?? 'an officer'

      let turn = 0
      const fetchAll = async () => {
        const mine = ++turn
        try {
          const all = await cityData.loadOperations(useCommunity.getState().reports)
          // A server also says when this desk last looked. The demo starts with nothing seen.
          if (mine === turn) set({ seen: {}, ...all, status: 'ready' })
        } catch {
          // In a live build, what is on screen is still the best there is.
          if (!isLive || get().status !== 'ready') set({ status: 'error' })
        }
      }
      return {
        officers: [],
        orders: {},
        history: [],
        pastLoaded: false,
        seen: {},
        status: 'idle',
        load: async () => {
          if (get().status !== 'ready') await fetchAll()
        },
        reload: fetchAll,
        loadHistory: async () => {
          if (!get().pastLoaded) set({ history: await cityData.loadHistory().catch(() => []), pastLoaded: true })
        },

        accept: (reportId, note, plan) => {
          const desk = mine(reportId)
          if (!desk || !useCommunity.getState().moveReport(reportId, { status: 'assigned', note })) return false
          change(desk.report, ({ log }) => ({
            createdAt: Date.now(), done: [], ...plan,
            log: [...log, line(desk.official.name, plan ? `Accepted, and given to ${officerName(plan.officerId)}.` : 'Accepted. Waiting for an officer.')],
          }))
          return true
        },
        plan: (reportId, plan) => {
          const desk = mine(reportId)
          if (!desk) return
          const before = orderFor(desk.report, get().orders)
          const returned = stageOf(desk.report, before) === 'returned'
          // Work that a citizen sent back starts over, in public too.
          if (returned && !useCommunity.getState().moveReport(reportId, { status: 'assigned', note: 'We have read your answer. A crew is coming back.' })) return
          const same = before?.officerId === plan.officerId && !returned
          change(desk.report, ({ log, done }) => ({
            ...plan, done: returned ? [] : done,
            log: [...log, line(desk.official.name, returned ? `Sent back out with ${officerName(plan.officerId)}.` : same ? 'Changed the visit.' : `Given to ${officerName(plan.officerId)}.`)],
          }))
        },
        start: (reportId, note) => {
          const desk = mine(reportId)
          if (!desk || !useCommunity.getState().moveReport(reportId, { status: 'in_progress', note })) return false
          change(desk.report, ({ log }) => ({ log: [...log, line(desk.official.name, 'Crew is on site.')] }))
          return true
        },
        tick: (reportId, step, on) => {
          const desk = mine(reportId)
          if (desk) change(desk.report, ({ done }) => ({ done: on ? [...done.filter((d) => d !== step), step] : done.filter((d) => d !== step) }))
        },
        write: (reportId, body, shared) => {
          const desk = mine(reportId)
          if (!desk) return
          change(desk.report, ({ log }) => ({ log: [...log, line(desk.official.name, body.trim(), shared)] }))
          if (shared) useCommunity.getState().postUpdate(reportId, body)
        },
        finish: (reportId, note, proof) => {
          const desk = mine(reportId)
          if (!desk || !proof.length || !useCommunity.getState().moveReport(reportId, { status: 'resolved', note, media: proof })) return false
          change(desk.report, ({ log }) => ({ done: checklists[desk.report.category].map((s) => s.id), log: [...log, line(desk.official.name, 'Marked as fixed, with proof.')] }))
          return true
        },
        remind: (reportId) => {
          const desk = mine(reportId)
          if (!desk || desk.report.status !== 'resolved') return
          change(desk.report, ({ log }) => ({ remindedAt: Date.now(), log: [...log, line(desk.official.name, 'Asked the citizen for an answer.')] }))
          cityData.remindAuthor(desk.report).catch((error: unknown) => toast.error('The reminder did not go out', reasonOf(error, 'Check your connection and try again.')))
        },
        setShift: (officerId, onShift) => {
          const officer = get().officers.find((o) => o.id === officerId)
          if (!officer || officer.departmentId !== officialNow()?.departmentId) return
          const put = (value: boolean) => set((s) => ({ officers: s.officers.map((o) => (o.id === officerId ? { ...o, onShift: value } : o)) }))
          put(onShift)
          commit(() => put(!onShift), cityData.saveOfficer({ ...officer, onShift }))
        },
        markSeen: (departmentId) => {
          const at = Date.now()
          set((s) => ({ seen: { ...s.seen, [departmentId]: at } }))
          // Losing this only shows an old alert as new again, which is not worth a message.
          cityData.markDeskSeen(departmentId, at).catch(() => undefined)
        },

        receive: (event) => {
          if (event.type === 'field') {
            const order = get().orders[event.reportId]
            const officer = get().officers.find((o) => o.id === event.officerId)
            if (order && officer) set((s) => ({ orders: { ...s.orders, [event.reportId]: { ...order, log: [...order.log, { id: `field-${event.at}`, at: event.at, by: officer.name, body: event.body, shared: false }] } } }))
            if (officer && officer.departmentId === officialNow()?.departmentId) toast.info(`${officer.name} sent an update`, event.body)
            return
          }
          // The desk hears at once when a citizen answers.
          if (event.type !== 'status' || event.event.by !== 'citizen') return
          const report = reportOf(event.reportId)
          if (!report || report.departmentId !== officialNow()?.departmentId) return
          if (event.event.status === 'confirmed') toast.success('A citizen confirmed a repair', report.title)
          else toast.info('A citizen sent work back', `${report.title}. “${event.event.note ?? ''}”`)
        },
      }
    },
    {
      ...serverSide,
      name: 'citypulse.operations',
      version: 1,
      partialize: ({ officers, orders, seen, status }) => ({ officers, orders, seen, status: status === 'ready' ? ('ready' as const) : ('idle' as const) }),
    },
  ),
)
