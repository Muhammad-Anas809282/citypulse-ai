import { RefreshCw } from 'lucide-react'
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { activeSignals, districtAt, zoneFor, type CitySignal, type District, type DistrictId, type Zone } from '@/domain/city'
import { isHeld } from '@/domain/community'
import { orderFor, type Officer, type Official } from '@/domain/operations'
import { recordOf, type JobRecord } from '@/domain/performance'
import type { Admin } from '@/domain/platform'
import { disputeReasons } from '@/domain/report'
import type { Category, Citizen, Department, Report } from '@/domain/types'
import { useNow } from '@/lib/time'
import { useCity } from '@/store/city'
import { useCommunity } from '@/store/community'
import { useDirectory } from '@/store/directory'
import { useOperations } from '@/store/operations'
import { usePlatform } from '@/store/platform'
import { useAdminPerson } from '@/store/session'
import { Button, Card, EmptyState, Skeleton } from '../ui'

/** Everything an administrator's screens share: the whole city, not one department. */
interface Office {
  now: number
  admin: Admin
  /** Every report, held ones included. */
  reports: Report[]
  /** Reports that departments can see. */
  published: Report[]
  citizens: Citizen[]
  departments: Department[]
  categories: Category[]
  /** Everyone who was ever let in. Those in `officials` still may sign in. */
  staff: Official[]
  officials: Official[]
  officers: Officer[]
  districts: District[]
  zones: Zone[]
  signals: CitySignal[]
  districtOf: (report: Report) => DistrictId | undefined
}

const Context = createContext<Office | null>(null)

export function useOffice(): Office {
  const office = useContext(Context)
  if (!office) throw new Error('Admin screens belong inside <OfficeGate>')
  return office
}

function OfficeProvider({ admin, children }: { admin: Admin; children: ReactNode }) {
  const now = useNow()
  const { reports, citizens } = useCommunity()
  const { departments, categories, staff, officials } = useDirectory()
  const officers = useOperations((s) => s.officers)
  const { districts, zones, signals: readings } = useCity()
  const published = useMemo(() => reports.filter((r) => !isHeld(r)), [reports])
  const signals = useMemo(() => activeSignals(readings, reports), [readings, reports])
  /** Finding a district means testing long borders, so each place is looked up once. */
  const homes = useMemo(() => new Map(reports.map((r) => [r.id, districtAt(r.position, districts)?.id])), [reports, districts])
  const office = useMemo(
    () => ({ now, admin, reports, published, citizens, departments, categories, staff, officials, officers, districts, zones, signals, districtOf: (r: Report) => homes.get(r.id) }),
    [now, admin, reports, published, citizens, departments, categories, staff, officials, officers, districts, zones, signals, homes],
  )
  return <Context.Provider value={office}>{children}</Context.Provider>
}

const Loading = () => (
  <div role="status" aria-label="Loading the office" className="grid gap-5 p-1">
    <Skeleton className="h-9 w-64" />
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-28 rounded-lg" />)}</div>
    <Skeleton className="h-72 rounded-lg" />
  </div>
)

/** Waits for the city, the reports, the departments' records and the platform's own, then opens the screen. */
export function OfficeGate({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const admin = useAdminPerson()
  const directory = useDirectory()
  const community = useCommunity()
  const city = useCity()
  const operations = useOperations()
  const platform = usePlatform()
  const { load } = city
  useEffect(() => {
    void load()
  }, [load])
  const states = [directory.status, community.status, city.status, operations.status, platform.status]
  if (states.includes('error')) {
    const retry = () => {
      void platform.load()
      void directory.load()
      void community.load().then(operations.load)
      void city.load()
    }
    return <Card><EmptyState heading="h1" icon={RefreshCw} title="The office did not load" action={<Button onClick={retry}>Try again</Button>}>Check your connection, then try again.</EmptyState></Card>
  }
  if (!admin || states.some((s) => s !== 'ready')) return fallback ?? <Loading />
  return <OfficeProvider key={admin.id} admin={admin}>{children}</OfficeProvider>
}

/** Every department's past and present jobs, as rows to count. */
export function useCityRecords(): { records: JobRecord[]; ready: boolean } {
  const { published, zones, districtOf } = useOffice()
  const { history, orders, loadHistory } = useOperations()
  useEffect(() => {
    void loadHistory()
  }, [loadHistory])
  const records = useMemo(() => {
    if (!history.length) return []
    const live = published.map((r) => {
      const district = districtOf(r)
      return recordOf(r, orderFor(r, orders), (district && zoneFor(zones, r.departmentId, district)?.id) ?? '', disputeReasons, district)
    })
    return [...history, ...live]
  }, [history, published, orders, zones, districtOf])
  return { records, ready: history.length > 0 }
}
