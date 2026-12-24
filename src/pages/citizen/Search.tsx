import { MapPin, SearchX } from 'lucide-react'
import { useDeferredValue, useEffect, useRef, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Highlight } from '@/components/community/Highlight'
import { IncidentRow } from '@/components/community/IncidentRow'
import { areaPath, CommunityGate, PersonAvatar, personPath } from '@/components/community/parts'
import { PageHeader } from '@/components/PageHeader'
import { Reveal } from '@/components/motion/Reveal'
import { Button, Card, categoryIcon, DemoTag, EmptyState, SearchInput, Tabs } from '@/components/ui'
import { searchCommunity } from '@/domain/community'
import { useCommunity, usePublicReports } from '@/store/community'
import { useDirectory } from '@/store/directory'

const row = 'flex min-h-14 items-center gap-3 rounded-md px-2 transition-colors duration-150 hover:bg-hover'

function Block({ title, children }: { title?: string; children: ReactNode }) {
  return <section className="mt-6 first:mt-0">{title && <h2 className="mb-1 text-h3">{title}</h2>}{children}</section>
}

function Results({ query }: { query: string }) {
  const citizens = useCommunity((s) => s.citizens)
  const reports = usePublicReports()
  const { areas, categories } = useDirectory()
  const found = searchCommunity(query, { reports, citizens }, areas, categories)
  const total = found.reports.length + found.people.length + found.areas.length

  const reportList = <ul className="divide-y divide-line">{found.reports.map((r) => <li key={r.id}><IncidentRow report={r} query={query} /></li>)}</ul>
  const people = (
    <ul className="-mx-2">
      {found.people.map((c) => (
        <li key={c.id}><Link to={personPath(c.id)} className={row}><PersonAvatar id={c.id} /><span className="min-w-0"><span className="block truncate font-semibold"><Highlight text={c.name} query={query} /></span><span className="block text-small text-ink-3"><Highlight text={c.homeArea ?? 'Karachi'} query={query} /></span></span></Link></li>
      ))}
    </ul>
  )
  const areaList = (
    <ul className="-mx-2">
      {found.areas.map((a) => {
        const count = reports.filter((r) => r.area === a).length
        return <li key={a}><Link to={areaPath(a)} className={row}><span className="grid size-9 place-items-center rounded-md bg-sunken text-ink-2"><MapPin size={18} aria-hidden /></span><span><span className="block font-semibold"><Highlight text={a} query={query} /></span><span className="tabular block text-small text-ink-3">{count} {count === 1 ? 'report' : 'reports'}</span></span></Link></li>
      })}
    </ul>
  )
  if (!total) return <EmptyState icon={SearchX} title={`Nothing matches “${query}”`}>Check the spelling, or try an area such as Lyari or a problem such as water.</EmptyState>

  const items = [
    { value: 'all', label: 'All', count: total, content: <>{found.areas.length > 0 && <Block title="Areas">{areaList}</Block>}{found.people.length > 0 && <Block title="People">{people}</Block>}{found.reports.length > 0 && <Block title="Reports">{reportList}</Block>}</> },
    ...(found.reports.length ? [{ value: 'reports', label: 'Reports', count: found.reports.length, content: <div className="-mt-4">{reportList}</div> }] : []),
    ...(found.people.length ? [{ value: 'people', label: 'People', count: found.people.length, content: people }] : []),
    ...(found.areas.length ? [{ value: 'areas', label: 'Areas', count: found.areas.length, content: areaList }] : []),
  ]
  return <><p role="status" className="sr-only">{total} results</p><Tabs headed key={query} label="Results" items={items} /></>
}

function Suggestions({ onPick }: { onPick: (text: string) => void }) {
  const { areas, categories } = useDirectory()
  return (
    <>
      <Block title="Browse by problem">
        <div className="mt-2 flex flex-wrap gap-2">{categories.map((c) => <Button key={c.id} variant="secondary" size="sm" icon={categoryIcon[c.id]} onClick={() => onPick(c.label)}>{c.label}</Button>)}</div>
      </Block>
      <Block title="Browse by area">
        <div className="mt-2 flex flex-wrap gap-2">{areas.map((a) => <Button key={a} variant="secondary" size="sm" onClick={() => onPick(a)}>{a}</Button>)}</div>
      </Block>
    </>
  )
}

export default function Search() {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const settled = useDeferredValue(query.trim())
  const box = useRef<HTMLDivElement>(null)
  const setQuery = (q: string) => setParams(q ? { q } : {}, { replace: true, preventScrollReset: true })
  useEffect(() => {
    box.current?.querySelector('input')?.focus()
  }, [])
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Search" description="Find a report, a neighbour or an area." aside={<DemoTag />} />
      <div ref={box} className="mb-5"><SearchInput label="Search reports, people and areas" placeholder="Try “manhole”, “Lyari” or “KHI-2041”" value={query} onValueChange={setQuery} /></div>
      <CommunityGate>
        <Reveal from="left"><Card>{settled ? <Results query={settled} /> : <Suggestions onPick={setQuery} />}</Card></Reveal>
      </CommunityGate>
    </div>
  )
}
