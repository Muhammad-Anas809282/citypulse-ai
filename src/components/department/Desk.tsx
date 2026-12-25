import { RefreshCw } from 'lucide-react'
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { askRisks } from '@/data/ai/readings/risks'
import { activeSignals, districtAt, zoneFor, type CitySignal, type District, type DistrictId, type Zone } from '@/domain/city'
import { isHeld } from '@/domain/community'
import { isLate } from '@/domain/explorer'
import { orderFor, stageOf, type Officer, type Official, type Stage, type WorkOrder } from '@/domain/operations'
import { joined, recordOf, type JobRecord } from '@/domain/performance'
import { byPriority, noReading, priorityOf, type Priority } from '@/domain/priority'
import { disputeReasons } from '@/domain/report'
import type { Department, Report } from '@/domain/types'
import { useNow } from '@/lib/time'
import { useReading } from '@/lib/useReading'
import { useCity } from '@/store/city'
import { useCommunity } from '@/store/community'
import { useDirectory, useOfficial } from '@/store/directory'
import { useOperations } from '@/store/operations'
import { Alert, Button, Card, EmptyState, Skeleton } from '../ui'

/** One report with everything the desk knows about it. */
export interface Job {
  report: Report
  order?: WorkOrder
  stage: Stage
  zone?: Zone
  districtId?: DistrictId
  officer?: Officer
  priority: Priority
  late: boolean
}

interface Desk {
  now: number
  official: Official
  department: Department
  zones: Zone[]
  districts: District[]
  officers: Officer[]
  /** Every report of this department, most urgent first. */
  jobs: Job[]
  /** Live city readings. */
  signals: CitySignal[]
}

const Context = createContext<Desk | null>(null)

export function useDesk(): Desk {
  const desk = useContext(Context)
  if (!desk) throw new Error('Portal screens belong inside <DeskGate>')
  return desk
}

function DeskProvider({ official, department, children }: { official: Official; department: Department; children: ReactNode }) {
  const now = useNow()
  const reports = useCommunity((s) => s.reports)
  const { officers: everyone, orders } = useOperations()
  const { zones: allZones, districts, signals: measured } = useCity()
  const { id } = department

  const own = useMemo(() => reports.filter((r) => r.departmentId === id && !isHeld(r)), [reports, id])
  const signals = useMemo(() => activeSignals(measured, reports), [measured, reports])
  const zones = useMemo(() => allZones.filter((z) => z.departmentId === id), [allZones, id])
  const officers = useMemo(() => everyone.filter((o) => o.departmentId === id), [everyone, id])
  /** Finding a district means testing long borders, so each place is looked up once. */
  const homes = useMemo(() => new Map(own.map((r) => [r.id, districtAt(r.position, districts)?.id])), [own, districts])
  const risks = useReading(() => askRisks(own, signals), [own, signals])
  const jobs = useMemo(
    () =>
      own
        .map((report): Job => {
          const order = orderFor(report, orders)
          return {
            report, order, stage: stageOf(report, order), zone: zoneFor(zones, id, homes.get(report.id)!), districtId: homes.get(report.id), officer: officers.find((o) => o.id === order?.officerId),
            priority: priorityOf(report, risks.value?.get(report.id) ?? noReading, now), late: isLate(report, now),
          }
        })
        .sort(byPriority),
    [own, orders, homes, officers, risks.value, now, zones, id],
  )
  const desk = useMemo(() => ({ now, official, department, zones, districts, officers, jobs, signals }), [now, official, department, zones, districts, officers, jobs, signals])
  return (
    <Context.Provider value={desk}>
      {risks.status === 'error' && <div className="mb-5"><Alert tone="warning" title="The AI did not answer" action={<Button size="sm" variant="secondary" onClick={risks.retry}>Try again</Button>}>The queue is sorted by severity, people and time. Danger in the words and the forecast are left out.</Alert></div>}
      {children}
    </Context.Provider>
  )
}

const Loading = () => (
  <div role="status" aria-label="Loading your desk" className="grid gap-5 p-1">
    <Skeleton className="h-9 w-64" />
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-28 rounded-lg" />)}</div>
    <Skeleton className="h-72 rounded-lg" />
  </div>
)

/** Waits for the reports, the city and the department's own records, then hands them to the screen. */
export function DeskGate({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const official = useOfficial()
  const directory = useDirectory()
  const community = useCommunity()
  const city = useCity()
  const operations = useOperations()
  const { load } = city
  useEffect(() => {
    void load()
  }, [load])
  const department = directory.departments.find((d) => d.id === official?.departmentId)
  if ([directory.status, community.status, city.status, operations.status].includes('error')) {
    const retry = () => {
      void directory.load()
      void community.load().then(operations.load)
      void city.load()
    }
    return <Card><EmptyState heading="h1" icon={RefreshCw} title="Your desk did not load" action={<Button onClick={retry}>Try again</Button>}>Check your connection, then try again.</EmptyState></Card>
  }
  if (!official || !department || community.status !== 'ready' || city.status !== 'ready' || operations.status !== 'ready') return fallback ?? <Loading />
  // A different official is a different desk, so nothing half-typed carries over.
  return <DeskProvider key={official.id} official={official} department={department}>{children}</DeskProvider>
}

/** Past and present jobs as rows to count. Empty until the past has loaded. */
export function useRecords(): { records: JobRecord[]; ready: boolean } {
  const { jobs, department, zones } = useDesk()
  const { history, pastLoaded, loadHistory } = useOperations()
  useEffect(() => {
    void loadHistory()
  }, [loadHistory])
  const records = useMemo(
    () => (pastLoaded ? joined(history.filter((r) => r.departmentId === department.id).map((r) => ({ ...r, zoneId: (r.districtId && zoneFor(zones, department.id, r.districtId)?.id) ?? r.zoneId })), jobs.map((j) => recordOf(j.report, j.order, j.zone?.id ?? '', disputeReasons, j.districtId))) : []),
    [history, pastLoaded, jobs, department.id, zones],
  )
  return { records, ready: pastLoaded }
}
