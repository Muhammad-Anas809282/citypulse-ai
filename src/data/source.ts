import type { CitySignal, District, Zone } from '@/domain/city'
import type { Commute, Journey } from '@/domain/commute'
import type { ModelRun } from '@/domain/intelligence'
import type { Officer, Official, WorkOrder } from '@/domain/operations'
import { isHeld } from '@/domain/community'
import type { Appeal, StaffRequest } from '@/domain/platform'
import type { JobRecord } from '@/domain/performance'
import type { PulseDay } from '@/domain/pulse'
import { disputeReasons } from '@/domain/report'
import type { NewReport } from '@/domain/reporting'
import type { Category, Comment, CommunityEvent, CommunitySnapshot, Department, Flag, Persona, Report, ReportStatus, Role, StatusEvent } from '@/domain/types'
import { readComment } from './ai/moderation'
import { seedCommunity, simulatedCitizens, simulatedNeighbours, simulatedOfficial, simulatedReplies } from './community'
import type { TravelSnapshot } from './commutes'
import { areas, categories, departments, personas, sampleReports, type SampleReport } from './karachi'
import { simulatedEvent } from './lifecycle'
import type { OperationsSnapshot } from './operations'
import { messageFor, type AdminAction, type PlatformSnapshot } from './platform'
import { officials } from './staff'

export type EngagementAction = 'confirm' | 'save' | 'follow' | 'helpful'

export interface CitySnapshot {
  districts: District[]
  zones: Zone[]
  signals: CitySignal[]
  pulseHistory: PulseDay[]
}

/**
 * The only door between UI and data. The mock below answers from memory. A REST or
 * Socket.IO implementation can satisfy the same interface and be swapped in at `cityData`.
 */
export interface CityDataSource {
  listDepartments(): Promise<Department[]>
  listCategories(): Promise<Category[]>
  listAreas(): Promise<string[]>
  listSampleReports(): Promise<SampleReport[]>
  getPersona(role: Role): Promise<Persona>
  listOfficials(): Promise<Official[]>

  loadCommunity(): Promise<CommunitySnapshot>
  /** Districts, department zones and readings for the city map. */
  loadCity(): Promise<CitySnapshot>
  /** Saved commutes and past journeys. */
  loadTravel(): Promise<TravelSnapshot>
  saveCommute(commute: Commute): Promise<void>
  removeCommute(commuteId: string): Promise<void>
  addJourney(journey: Journey): Promise<void>
  /** Forgets every past journey of one citizen. */
  clearJourneys(citizenId: string): Promise<void>
  setEngagement(accountId: string, action: EngagementAction, targetId: string, on: boolean): Promise<void>
  addComment(comment: Comment, report: Report): Promise<void>
  removeComment(commentId: string): Promise<void>
  followReport(accountId: string, report: Report): Promise<void>
  /** The server gives the report its number. */
  submitReport(report: NewReport): Promise<Report>
  /** The person who reported it says whether the fix worked. */
  answerResolution(report: Report, answer: StatusEvent): Promise<void>
  /** Demo only. Picks up a review that a page reload interrupted. */
  resumeReview(report: Report): void

  /** Field officers and work orders. The mock builds them from the reports in this browser; a server ignores the argument. */
  loadOperations(reports: Report[]): Promise<OperationsSnapshot>
  /** Jobs of the past twelve weeks, for the performance screens. */
  loadHistory(): Promise<JobRecord[]>
  /** A department moves a report. The server tells the person who sent it, and everyone who follows it. */
  moveReport(report: Report, event: StatusEvent, followerIds: string[]): Promise<void>
  /** A department's public word on a report. */
  postUpdate(comment: Comment, report: Report, followerIds: string[]): Promise<void>
  /** Asks the person who sent it whether the fix worked. */
  remindAuthor(report: Report): Promise<void>
  saveOrder(order: WorkOrder): Promise<void>
  saveOfficer(officer: Officer): Promise<void>

  /** Rules, settings, and everything waiting for an administrator. */
  loadPlatform(): Promise<PlatformSnapshot>
  /** What the AI said about past reports, beside what people decided. */
  loadModelRuns(): Promise<ModelRun[]>
  /** An administrator's decision. The server checks it, logs it, and tells the person it is about. */
  decide(action: AdminAction): Promise<void>
  /** A citizen asks a moderator to look. */
  sendFlag(flag: Flag): Promise<void>
  sendAppeal(appeal: Appeal): Promise<void>
  /** Someone who works at a department asks to be let in. */
  askForAccess(request: StaffRequest): Promise<void>
  /** Live updates. Returns a function that stops listening. */
  subscribe(listener: (event: CommunityEvent) => void): () => void
}

/** Report numbers carry on after the demo data and survive a reload. */
const SEQUENCE = 'citypulse.sequence'
const FIRST_NUMBER = 2045
const sequence = {
  next: () => {
    // A browser from an earlier phase may have stopped at a lower number.
    const number = Math.max(FIRST_NUMBER, Number(localStorage.getItem(SEQUENCE)))
    localStorage.setItem(SEQUENCE, String(number + 1))
    return `KHI-${number}`
  },
  reset: () => localStorage.removeItem(SEQUENCE),
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function createMockCityData(): CityDataSource {
  const listeners = new Set<(event: CommunityEvent) => void>()
  const emit = (event: CommunityEvent) => listeners.forEach((listen) => listen(event))
  /** One simulated reaction per report and kind, so the demo feels alive without nagging. */
  const reacted = new Set<string>()
  const once = (key: string, delay: number, run: () => void) => {
    if (reacted.has(key)) return
    reacted.add(key)
    setTimeout(run, delay)
  }

  /** The newest status the mock has sent, so a timer never repeats a step someone already played. */
  const latest = new Map<string, ReportStatus>()
  const statusOf = (report: Report) => latest.get(report.id) ?? report.status

  const nameOf = (id: string | undefined) => departments.find((d) => d.id === id)?.shortName ?? 'The department'
  /** What the author hears, then what a follower hears. */
  const headline: Partial<Record<ReportStatus, (department: string) => [string, string]>> = {
    assigned: (d) => [`${d} accepted your report`, `${d} accepted a report you follow`],
    in_progress: (d) => [`${d} has started work on your report`, 'A report you follow is in progress'],
    resolved: (d) => [`${d} says your report is fixed`, `${d} says a report you follow is fixed`],
    rejected: (d) => [`${d} did not accept your report`, 'A report you follow was not accepted'],
  }
  let told = 0
  const notify = (recipientId: string, kind: 'status' | 'official' | 'account', title: string, body: string, report: Pick<Report, 'id'> | null, at: number) =>
    emit({ type: 'notification', notification: { id: `${kind}-${at}-${++told}`, recipientId, kind, title, body, reportId: report?.id, createdAt: at, read: false } })
  /** Tells everyone concerned about a step a department has taken. */
  const announce = (report: Report, { status, note, passedTo, at }: StatusEvent, followerIds: string[]) => {
    // Work that a citizen sent back is not accepted twice. It starts again.
    const again = status === 'assigned' && report.history.at(-1)?.by === 'citizen'
    const [mine, followed] = again ? [`${nameOf(report.departmentId)} is sending a crew back`, `${nameOf(report.departmentId)} is trying again on a report you follow`] : passedTo ? [`Your report is now with ${nameOf(passedTo)}`, `${nameOf(passedTo)} now has a report you follow`] : (headline[status]?.(nameOf(report.departmentId)) ?? [])
    if (!mine || !followed) return
    if (note) emit({ type: 'comment', comment: { id: `update-${at}`, reportId: report.id, authorId: report.departmentId, official: true, body: note, createdAt: at, helpfulCount: 0 } })
    const words = `${report.title}. ${note ?? ''}`.trim()
    notify(report.authorId, 'status', mine, status === 'resolved' ? `${report.title}. Do you agree?` : words, report, at)
    for (const id of followerIds) if (id !== report.authorId) notify(id, 'status', followed, words, report, at)
  }

  /** The AI check, a moment after a report arrives. If it was not sure, nothing moves until a moderator has read it. */
  const review = (report: Report) => {
    if (isHeld(report)) return
    setTimeout(() => {
      if (statusOf(report) !== 'submitted') return
      latest.set(report.id, 'under_review')
      emit({ type: 'status', reportId: report.id, event: simulatedEvent(report, 'under_review', Date.now()) })
    }, 4000)
  }

  /** Which officer has which report, so a simulated message comes from the right person. */
  const crews = new Map<string, string>()
  const sentBack = new Set<string>()
  /** A fictional neighbour goes to look, then agrees. One of them is never satisfied with the first try. */
  const answerFor = (report: Report, delay: number) => {
    if (!simulatedCitizens.includes(report.authorId)) return
    setTimeout(() => {
      if (statusOf(report) !== 'resolved') return
      const picky = report.authorId === 'kamran' && !sentBack.has(report.id)
      if (picky) sentBack.add(report.id)
      const status: ReportStatus = picky ? 'assigned' : 'confirmed'
      latest.set(report.id, status)
      const at = Date.now()
      emit({ type: 'status', reportId: report.id, event: { id: `answer-${at}`, status, at, by: 'citizen', note: picky ? `${disputeReasons[2]}. The far end is still the same as before.` : 'Went past to check. It is fixed, thank you.' } })
    }, delay)
  }

  return {
    listDepartments: async () => departments,
    listCategories: async () => categories,
    listAreas: async () => areas,
    listSampleReports: async () => sampleReports,
    getPersona: async (role) => personas[role],
    listOfficials: async () => officials,

    loadCommunity: async () => {
      await pause(450)
      latest.clear()
      reacted.clear()
      sentBack.clear()
      sequence.reset()
      return seedCommunity(Date.now())
    },
    loadCity: async () => {
      // Border shapes are heavy, so they download only when a map needs them.
      const [{ districts }, { zones, seedSignals, seedPulseHistory }] = await Promise.all([import('./geo/districts'), import('./signals')])
      const now = Date.now()
      return { districts, zones, signals: seedSignals(now), pulseHistory: seedPulseHistory(now) }
    },
    loadTravel: async () => (await import('./commutes')).seedTravel(Date.now()),
    saveCommute: () => pause(120),
    removeCommute: () => pause(120),
    addJourney: () => pause(120),
    clearJourneys: () => pause(120),
    setEngagement: () => pause(120),
    removeComment: () => pause(120),

    addComment: async (comment, report) => {
      await pause(200)
      const found = readComment(comment.body)
      if (found) {
        const at = Date.now()
        setTimeout(() => emit({ type: 'flag', flag: { id: `flag-${at}`, kind: 'comment', targetId: comment.id, by: 'ai', at, ...found } }), 1500)
        // Nobody answers something that may be gone in a minute.
        return
      }
      const replier = report.authorId === comment.authorId ? 'zainab' : report.authorId
      once(`reply:${report.id}`, 5000, () => {
        const body = simulatedReplies[comment.body.length % simulatedReplies.length]!
        const createdAt = Date.now()
        emit({ type: 'comment', comment: { id: `sim-${createdAt}`, reportId: report.id, authorId: replier, parentId: comment.parentId ?? comment.id, body, createdAt, helpfulCount: 0 } })
        emit({ type: 'notification', notification: { id: `sim-n-${createdAt}`, recipientId: comment.authorId, kind: 'reply', title: 'A neighbour replied to you', body, reportId: report.id, createdAt, read: false } })
      })
    },

    followReport: async (accountId, report) => {
      await pause(120)
      if (report.status !== 'assigned' && report.status !== 'in_progress') return
      once(`official:${report.id}`, 7000, () => {
        const createdAt = Date.now()
        const department = departments.find((d) => d.id === report.departmentId)?.shortName ?? 'The department'
        emit({ type: 'comment', comment: { id: `sim-${createdAt}`, reportId: report.id, authorId: report.departmentId, official: true, body: simulatedOfficial, createdAt, helpfulCount: 0 } })
        emit({ type: 'notification', notification: { id: `sim-n-${createdAt}`, recipientId: accountId, kind: 'official', title: `${department} posted an update`, body: `${report.title}. ${simulatedOfficial}`, reportId: report.id, createdAt, read: false } })
      })
    },

    submitReport: async (submitted) => {
      await pause(900)
      const report: Report = { ...submitted, id: sequence.next() }
      latest.set(report.id, report.status)
      review(report)
      simulatedNeighbours.filter((id) => id !== report.authorId).forEach((citizenId, i) => {
        setTimeout(() => latest.has(report.id) && emit({ type: 'confirmed', reportId: report.id, citizenId }), 17_000 + i * 5000)
      })
      return report
    },
    answerResolution: async (report, answer) => {
      await pause(200)
      latest.set(report.id, answer.status)
    },
    resumeReview: review,

    loadOperations: async (reports) => {
      const [{ seedOperations }, { seedOfficers }] = await Promise.all([import('./operations'), import('./staff')])
      const snapshot = seedOperations(reports, seedOfficers(), Date.now())
      crews.clear()
      for (const order of Object.values(snapshot.orders)) if (order.officerId) crews.set(order.reportId, order.officerId)
      return snapshot
    },
    loadHistory: async () => {
      const [{ seedHistory }, { zones }, { seedOfficers }] = await Promise.all([import('./history'), import('./signals'), import('./staff')])
      return seedHistory(zones, seedOfficers(), Date.now())
    },
    moveReport: async (report, event, followerIds) => {
      latest.set(report.id, event.status)
      await pause(250)
      announce(report, event, followerIds)
      if (event.status === 'resolved') answerFor(report, 14_000)
      if (event.status !== 'in_progress') return
      const { fieldMessages } = await import('./operations')
      setTimeout(() => {
        const officerId = crews.get(report.id)
        if (officerId && statusOf(report) === 'in_progress') emit({ type: 'field', reportId: report.id, officerId, body: fieldMessages[report.category], at: Date.now() })
      }, 8000)
    },
    postUpdate: async (comment, report, followerIds) => {
      await pause(200)
      for (const id of new Set([report.authorId, ...followerIds])) notify(id, 'official', `${nameOf(report.departmentId)} posted an update`, `${report.title}. ${comment.body}`, report, comment.createdAt)
    },
    remindAuthor: async (report) => {
      await pause(200)
      latest.set(report.id, report.status)
      notify(report.authorId, 'status', `${nameOf(report.departmentId)} is waiting for your answer`, `${report.title}. Is it fixed?`, report, Date.now())
      answerFor(report, 6000)
    },
    saveOrder: async (order) => {
      if (order.officerId) crews.set(order.reportId, order.officerId)
      await pause(120)
    },
    saveOfficer: () => pause(120),

    loadPlatform: async () => (await import('./platform')).seedPlatform(Date.now()),
    loadModelRuns: async () => (await import('./modelRuns')).seedModelRuns(Date.now()),
    decide: async (action) => {
      await pause(200)
      const message = messageFor(action)
      if (message) notify(message.recipientId, message.reportId ? 'status' : 'account', message.title, message.body, message.reportId ? { id: message.reportId } : null, Date.now())
    },
    sendFlag: () => pause(150),
    sendAppeal: () => pause(150),
    askForAccess: () => pause(400),

    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export const cityData: CityDataSource = createMockCityData()
