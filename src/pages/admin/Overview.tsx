import { ArrowRight, BadgeCheck, CircleCheck, Scale, ShieldAlert } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo } from 'react'
import { Link } from 'react-router'
import { AuditLine } from '@/components/admin/AuditLine'
import { Health } from '@/components/admin/Health'
import { OfficeGate, useCityRecords, useOffice } from '@/components/admin/Office'
import { FigureLink } from '@/components/admin/parts'
import { appealPath, casePath, departmentPath, requestPath } from '@/components/admin/paths'
import { useWaiting, type WaitingItem } from '@/components/admin/useWaiting'
import { percent, plural } from '@/components/admin/words'
import { TimeAgo } from '@/components/community/parts'
import { Reveal } from '@/components/motion/Reveal'
import { PageHeader } from '@/components/PageHeader'
import { Badge, Button, Card, CardHeader, DemoTag, EmptyState, severityIcon, Skeleton, Table } from '@/components/ui'
import { isOpen } from '@/domain/community'
import { isLate } from '@/domain/explorer'
import { agreement, runOf } from '@/domain/intelligence'
import { figuresOf, joined, shareText, spanOf, steps } from '@/domain/performance'
import { cityPulse, pulseBand } from '@/domain/pulse'
import { useCity } from '@/store/city'
import { usePlatform } from '@/store/platform'

/** Only a live build has a second administrator to wait for. */
const Proposals = import.meta.env.VITE_DATA_MODE === 'live' ? lazy(() => import('@/components/admin/Proposals')) : null
const FlowChart = lazy(() => import('@/components/department/charts').then((m) => ({ default: m.FlowChart })))

const kinds: Record<WaitingItem['kind'], { label: string; one: string; none: string; icon: typeof Scale; path: (id?: string) => string }> = {
  case: { label: 'to moderate', one: 'to moderate', none: 'Nothing to moderate', icon: ShieldAlert, path: casePath },
  appeal: { label: 'appeals', one: 'appeal', none: 'No appeals', icon: Scale, path: appealPath },
  request: { label: 'access requests', one: 'access request', none: 'No access requests', icon: BadgeCheck, path: requestPath },
}

function ToDo() {
  const { items } = useWaiting()
  return (
    <Card padded={false} className="overflow-hidden">
      <div className="px-4 pt-5 pb-3 sm:px-5"><h2 className="text-h2">Waiting for you</h2><p className="text-small text-ink-3">Reports held back from a department come first, then the longest wait.</p></div>
      {items.length === 0 ? <EmptyState icon={CircleCheck} title="Nothing is waiting">New work lands here by itself.</EmptyState> : (
        <ul className="divide-y divide-line border-t border-line">
          {items.slice(0, 6).map((i) => {
            const { icon: Icon, path } = kinds[i.kind]
            return (
              <li key={i.id} className="group relative flex items-center gap-4 px-4 py-3.5 transition-colors duration-150 hover:bg-hover/50 sm:px-5">
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-sunken text-ink-2"><Icon size={19} aria-hidden /></span>
                <div className="min-w-0 flex-1"><h3 className="text-h3 leading-snug"><Link to={path(i.id)} className="transition-colors duration-150 group-hover:text-primary after:absolute after:inset-0">{i.title}</Link></h3><p className="line-clamp-1 text-small text-ink-2">{i.body}</p></div>
                <TimeAgo at={i.at} className="shrink-0 text-small text-ink-3" />
              </li>
            )
          })}
        </ul>
      )}
      <ul className="grid grid-cols-3 divide-x divide-line border-t border-line">
        {(Object.keys(kinds) as WaitingItem['kind'][]).map((k) => {
          const n = items.filter((i) => i.kind === k).length
          return <li key={k}><Link to={kinds[k].path()} className="block px-3 py-3 text-center text-small text-ink-2 transition-colors duration-150 hover:bg-hover hover:text-ink">{n ? <><span className="tabular font-semibold text-ink">{n}</span> {n === 1 ? kinds[k].one : kinds[k].label}</> : kinds[k].none}</Link></li>
        })}
      </ul>
    </Card>
  )
}

function Screen() {
  const { now, published, signals, districts, departments } = useOffice()
  const { records, ready } = useCityRecords()
  const { items } = useWaiting()
  const { runs, runsLoaded, loadRuns, audit } = usePlatform()
  const history = useCity((s) => s.pulseHistory)
  useEffect(() => {
    void loadRuns()
  }, [loadRuns])
  const pulse = useMemo(() => cityPulse(published, signals, districts, now), [published, signals, districts, now])
  const yesterday = history.at(-1)
  const before = yesterday && Math.round(Object.values(yesterday.scores).reduce((a, b) => a + b, 0) / Object.values(yesterday.scores).length)
  const band = pulseBand(pulse.score)
  const open = published.filter(isOpen)
  const late = open.filter((r) => isLate(r, now)).length
  const agreed = useMemo(() => {
    const month = now - 28 * 86_400_000
    return agreement(joined(runs, published.flatMap((r) => runOf(r) ?? [])).filter((r) => r.at > month), 'category')
  }, [runs, published, now])
  const days = useMemo(() => steps(records, now, 14, 1), [records, now])
  const rows = useMemo(() => departments.map((d) => {
    const own = open.filter((r) => r.departmentId === d.id)
    return { d, open: own.length, late: own.filter((r) => isLate(r, now)).length, ...figuresOf(records.filter((r) => r.departmentId === d.id), spanOf(now, 28)) }
  }).sort((a, b) => b.late - a.late || b.open - a.open), [departments, open, records, now])
  const change = before === undefined ? 0 : pulse.score - before
  return (
    <>
      <PageHeader title="Karachi today" description={items.length ? `${plural(items.length, 'thing')} ${items.length === 1 ? 'waits' : 'wait'} for a decision from an administrator.` : 'Nothing waits for an administrator.'} aside={<DemoTag />} />
      <Reveal stagger className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <FigureLink to="/admin/analytics" label="City Pulse Score" value={pulse.score} note={<>{band.label}. {change === 0 ? 'Same as yesterday' : `${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} since yesterday`}</>} />
        <FigureLink to="/admin/analytics" label="Open reports" value={open.length} note={`${open.filter((r) => now - r.createdAt < 86_400_000).length} arrived in the past day`} />
        <FigureLink to="/admin/analytics" label="Past target" value={late} alarm={late > 0} note={`of ${open.length} open`} />
        <FigureLink to="/admin/intelligence?view=model" label="AI kept by people" value={runsLoaded ? percent(agreed) : <Skeleton className="my-2 h-7 w-16" />} note="Problems named right, past 4 weeks" />
      </Reveal>
      <div className="mt-6 grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 grid-cols-1 gap-5">
          {Proposals && <Suspense fallback={null}><Proposals /></Suspense>}
          <Reveal from="left"><ToDo /></Reveal>
          <Reveal from="below">
            <Card>
              <CardHeader title="Departments" description="Open work now, and the past 4 weeks" action={<Button asChild size="sm" variant="ghost" trailingIcon={ArrowRight} className="-mt-1 -mr-2"><Link to="/admin/departments">All departments</Link></Button>} className="mb-2" />
              <Table
                caption="Departments"
                rows={rows}
                rowKey={(r) => r.d.id}
                columns={[
                  { key: 'name', header: 'Department', className: 'min-w-36', cell: (r) => <Link to={departmentPath(r.d.id)} className="hit relative rounded-sm font-semibold hover:text-primary">{r.d.shortName}</Link> },
                  { key: 'open', header: 'Open', cell: (r) => <span className="tabular">{r.open}</span> },
                  { key: 'late', header: 'Late', cell: (r) => (r.late ? <Badge tone={r.late > 2 ? 'high' : 'moderate'} icon={severityIcon[r.late > 2 ? 'high' : 'moderate']}>{r.late}</Badge> : <span className="tabular text-ink-3">0</span>) },
                  { key: 'target', header: 'On target', cell: (r) => <span className="tabular">{ready ? shareText(r.onTarget) : '...'}</span> },
                  { key: 'agreed', header: 'Citizens agreed', cell: (r) => <span className="tabular">{ready ? shareText(r.agreed) : '...'}</span> },
                ]}
              />
            </Card>
          </Reveal>
        </div>
        <Reveal from="right" stagger className="grid min-w-0 grid-cols-1 gap-5">
          <Health />
          <Card>
            <CardHeader title="Latest decisions" action={<Button asChild size="sm" variant="ghost" trailingIcon={ArrowRight} className="-mt-1 -mr-2"><Link to="/admin/audit">Audit log</Link></Button>} className="mb-1" />
            <ul className="divide-y divide-line">{audit.filter((e) => !e.action.startsWith('Signed')).reverse().slice(0, 4).map((e) => <li key={e.id} className="py-3 last:pb-0"><AuditLine entry={e} brief /></li>)}</ul>
          </Card>
        </Reveal>
      </div>
      <Reveal from="below" className="mt-5">
        <Card><CardHeader title="Last 14 days" description="Reports across the city that came in each day, beside repairs" />{ready ? <Suspense fallback={<Skeleton className="h-50 w-full" />}><FlowChart points={days} height={172} label="Reports received and fixed across the city on each of the last 14 days" /></Suspense> : <Skeleton className="h-50 w-full" />}</Card>
      </Reveal>
    </>
  )
}

export default function Overview() {
  return <OfficeGate><Screen /></OfficeGate>
}
