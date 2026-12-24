import type { Department, Report } from './types'

/** Who did what, and when. Entries are only ever added. */

export type AuditArea = 'moderation' | 'people' | 'departments' | 'platform' | 'work'
export type AuditTarget = { kind: 'report' | 'citizen' | 'department' | 'staff' | 'rules' | 'zones' | 'settings'; id: string; label: string }

export interface AuditEntry {
  id: string
  at: number
  /** The name of the person, or of the department when the desk acted. */
  actor: string
  area: AuditArea
  /** In the past tense: "Removed a comment". */
  action: string
  target?: AuditTarget
  /** The reason that was given. */
  note?: string
  changes?: { label: string; before: string; after: string }[]
  /** Ties the entry to the one before it. Only entries written here have one. */
  seal?: string
}

/**
 * A short fingerprint (cyrb53). Enough to show a visitor how a sealed log works. A real server would use
 * a signed SHA-256 chain, because anyone who can edit this browser's storage can also redo these.
 */
function fingerprint(text: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57]
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    a = Math.imul(a ^ code, 2654435761)
    b = Math.imul(b ^ code, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16).padStart(14, '0')
}

const sealOf = ({ seal: _, ...entry }: AuditEntry, before: string) => fingerprint(`${before}|${JSON.stringify(entry, Object.keys(entry).sort())}|${JSON.stringify([entry.target, entry.changes])}`)

/** Adds an entry and seals it to the last one. Oldest first. */
export const addEntry = (log: AuditEntry[], entry: Omit<AuditEntry, 'seal'>): AuditEntry[] => [...log, { ...entry, seal: sealOf(entry, log.at(-1)?.seal ?? '') }]
export const sealAll = (entries: Omit<AuditEntry, 'seal'>[]) => entries.reduce<AuditEntry[]>(addEntry, [])

/** The first entry that was changed, or that follows a missing one. Null when the log is whole. */
export const brokenAt = (log: AuditEntry[]): AuditEntry | null => log.find((entry, i) => entry.seal !== sealOf(entry, log[i - 1]?.seal ?? '')) ?? null

const workWords = { assigned: 'Accepted a report', in_progress: 'Started work', resolved: 'Marked a report as fixed', rejected: 'Did not accept a report' } as const

/** What departments did, read from the reports themselves, so nothing has to be written down twice. */
export function workEntries(reports: Report[], departments: Department[]): AuditEntry[] {
  const office = (id: string) => departments.find((d) => d.id === id)
  return reports.flatMap((report) =>
    report.history.flatMap((e): AuditEntry[] => {
      const desk = office(e.by)
      const action = e.passedTo ? `Passed a report to ${office(e.passedTo)?.shortName ?? 'another department'}` : workWords[e.status as keyof typeof workWords]
      return desk && action ? [{ id: `${report.id}-${e.id}`, at: e.at, actor: desk.shortName, area: 'work', action, target: { kind: 'report', id: report.id, label: report.title }, note: e.note }] : []
    }),
  )
}

export interface AuditFilter {
  area: AuditArea | null
  actor: string | null
  /** Days back from now. */
  days: number | null
  words: string
}

/** Newest first. */
export function filterAudit(entries: AuditEntry[], { area, actor, days, words }: AuditFilter, now: number): AuditEntry[] {
  const terms = words.toLowerCase().split(/\s+/).filter(Boolean)
  return entries
    .filter((e) => (!area || e.area === area) && (!actor || e.actor === actor) && (!days || now - e.at <= days * 86_400_000))
    .filter((e) => {
      const text = `${e.actor} ${e.action} ${e.target?.id ?? ''} ${e.target?.label ?? ''} ${e.note ?? ''}`.toLowerCase()
      return terms.every((t) => text.includes(t))
    })
    .sort((a, b) => b.at - a.at)
}
