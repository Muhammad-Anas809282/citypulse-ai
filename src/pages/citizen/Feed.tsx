import { ArrowRight, Camera, FilterX, SearchX } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { signInDemo } from '@/app/demo'
import { isLive } from '@/lib/mode'
import { areaPath, CommunityGate, PersonAvatar, reportPath, TimeAgo } from '@/components/community/parts'
import { ConfirmButton } from '@/components/community/ReportActions'
import { IncidentCard } from '@/components/community/IncidentCard'
import { PageHeader } from '@/components/PageHeader'
import { Reveal } from '@/components/motion/Reveal'
import { wizardPath } from '@/components/report/paths'
import { Button, Card, CardHeader, DemoTag, EmptyState, Segmented, Select } from '@/components/ui'
import { buildFeed, isOpen, needsConfirmation, type FeedFilter, type FeedSort, type FeedState } from '@/domain/community'
import type { CategoryId, Citizen } from '@/domain/types'
import { useEngagement, usePublicReports, useViewer } from '@/store/community'
import { cn } from '@/lib/cn'
import { useDirectory } from '@/store/directory'
import { draftStarted, useDraft } from '@/store/draft'
import { useSession } from '@/store/session'

const PAGE = 6
const sorts: { value: FeedSort; label: string }[] = [
  { value: 'for-you', label: 'For you' },
  { value: 'latest', label: 'Latest' },
  { value: 'most-confirmed', label: 'Most confirmed' },
]
const states: { value: FeedState; label: string }[] = [
  { value: 'all', label: 'Open and closed' },
  { value: 'open', label: 'Open only' },
  { value: 'closed', label: 'Closed only' },
]
const oneOf = <T extends string>(value: string | null, options: { value: T }[], fallback: T) => options.find((o) => o.value === value)?.value ?? fallback

/** Filters live in the address, so a filtered feed can be shared and survives Back. */
function useFeedFilter() {
  const [params, setParams] = useSearchParams()
  const { areas, categories } = useDirectory()
  const area = params.get('area')
  const category = params.get('category')
  const filter: FeedFilter = {
    sort: oneOf(params.get('sort'), sorts, 'for-you'),
    state: oneOf(params.get('state'), states, 'all'),
    area: area && areas.includes(area) ? area : null,
    category: categories.find((c) => c.id === category)?.id ?? null,
  }
  const set = (key: keyof FeedFilter, value: string, blank: string) =>
    setParams((p) => {
      if (value === blank) p.delete(key)
      else p.set(key, value)
      return p
    }, { replace: true, preventScrollReset: true })
  const clear = () => setParams({}, { replace: true, preventScrollReset: true })
  return { filter, set, clear, filtered: Boolean(filter.area || filter.category || filter.state !== 'all') }
}

function NeedsYou({ viewer }: { viewer: Citizen }) {
  const reports = usePublicReports()
  const engagement = useEngagement()
  // Fixed for this visit, so a row does not vanish under the pointer when it is confirmed.
  const [ids] = useState(() => needsConfirmation(reports, viewer, engagement).map((r) => r.id))
  const rows = ids.flatMap((id) => reports.find((r) => r.id === id) ?? [])
  if (!rows.length) return null
  return (
    <Card>
      <CardHeader title="Have you seen these?" description="Near you, and waiting for more people to confirm." className="mb-1" />
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.id} className="py-3.5 last:pb-0">
            <Link to={reportPath(r.id)} className="rounded-sm text-body leading-snug font-semibold hover:text-primary">{r.title}</Link>
            <p className="mt-0.5 mb-2 text-small text-ink-3"><span className="whitespace-nowrap">{r.area},</span> <TimeAgo at={r.createdAt} /></p>
            <ConfirmButton report={r} size="sm" />
          </li>
        ))}
      </ul>
    </Card>
  )
}

function YourAreas({ viewer }: { viewer: Citizen }) {
  const reports = usePublicReports()
  const list = [viewer.homeArea, ...viewer.followedAreas].filter((a): a is string => Boolean(a))
  return (
    <Card>
      <CardHeader title="Your areas" className="mb-1" />
      {list.length === 0 && <p className="text-body text-ink-2">Choose where you live and this feed will start there.</p>}
      <ul className="-mx-2">
        {list.map((area) => {
          const open = reports.filter((r) => r.area === area && isOpen(r)).length
          return (
            <li key={area}>
              <Link to={areaPath(area)} className="group flex min-h-11 items-center gap-2 rounded-md px-2 transition-colors duration-150 hover:bg-hover">
                <span className="flex-1 truncate">{area}{area === viewer.homeArea && <span className="text-ink-3">, home</span>}</span>
                <span className="tabular text-small text-ink-2">{open} open</span>
                <ArrowRight size={16} aria-hidden className="text-ink-3 transition-transform duration-200 ease-out group-hover:translate-x-0.5" />
              </Link>
            </li>
          )
        })}
      </ul>
      <Button asChild variant="secondary" size="sm" className="mt-3 w-full"><Link to="/citizen/profile#areas">Change areas</Link></Button>
    </Card>
  )
}

function GuestCard() {
  const navigate = useNavigate()
  return (
    <Card>
      <h2 className="text-h2">You are looking around</h2>
      <p className="mt-2 text-body text-ink-2">Sign in to confirm what you have seen, join a conversation and follow a report until it is fixed.</p>
      <div className="mt-4 grid gap-2">
        <Button onClick={() => navigate('/sign-in')}>Sign in or join</Button>
        {!isLive && <Button variant="secondary" onClick={signInDemo}>Continue as Ayesha</Button>}
      </div>
    </Card>
  )
}

/** The quickest way in: looks like a message box, opens the report steps. */
function ReportEntry({ viewer }: { viewer: Citizen | null }) {
  const started = useDraft(draftStarted)
  return (
    <Link to={wizardPath()} className="group mb-5 flex items-center gap-3 rounded-lg border border-line bg-surface p-3 pr-4 transition-[border-color,scale] duration-150 ease-out hover:border-primary active:scale-[0.99] sm:p-4">
      {viewer ? <PersonAvatar id={viewer.id} /> : <span className="grid size-9 place-items-center rounded-full bg-primary-soft text-primary-ink"><Camera size={18} aria-hidden /></span>}
      <span className="min-w-0 flex-1 truncate text-ink-2 group-hover:text-ink">{started ? 'Finish the report you started' : 'Seen a problem? Show the city'}</span>
      <span className="inline-flex items-center gap-1.5 text-small font-semibold text-primary"><Camera size={17} aria-hidden className={cn(!viewer && 'hidden')} />Report</span>
    </Link>
  )
}

/** How far the list was opened, so pressing Back returns to the same place. */
let lastVisit = { key: '', shown: PAGE }

function useShownCount() {
  const { key } = useLocation()
  const [shown, setShown] = useState(() => (lastVisit.key === key ? lastVisit.shown : PAGE))
  useEffect(() => {
    lastVisit = { key, shown }
  }, [key, shown])
  return [shown, setShown] as const
}

function FeedList() {
  const { filter, set, clear, filtered } = useFeedFilter()
  const reports = usePublicReports()
  const { areas, categories } = useDirectory()
  const viewer = useViewer()
  const [now] = useState(Date.now)
  const [shown, setShown] = useShownCount()
  const { sort, state, area, category } = filter

  // Order is worked out once per filter, so confirming a report never makes the page jump.
  const order = useMemo(
    () => buildFeed(reports, { sort, state, area, category }, viewer, now).map((r) => r.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sort, state, area, category, viewer?.id, viewer?.homeArea, now, reports.length],
  )
  const list = order.flatMap((id) => reports.find((r) => r.id === id) ?? [])

  return (
    <div>
      <div className="mb-5 grid gap-3">
        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]"><Segmented label="Order" options={sorts} value={sort} onValueChange={(v) => { set('sort', v, 'for-you'); setShown(PAGE) }} /></div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Select label="Area" value={area ?? 'all'} onValueChange={(v) => set('area', v, 'all')} options={[{ value: 'all', label: 'All of Karachi' }, ...areas.map((a) => ({ value: a, label: a }))]} />
          <Select label="Problem" value={category ?? 'all'} onValueChange={(v) => set('category', v, 'all')} options={[{ value: 'all', label: 'Any problem' }, ...categories.map((c) => ({ value: c.id as CategoryId | 'all', label: c.label }))]} />
          <Select label="State" value={state} onValueChange={(v) => set('state', v, 'all')} options={states} className="max-sm:col-span-2" />
        </div>
        <div className="flex min-h-9 items-center justify-between gap-3">
          <p role="status" className="text-small text-ink-3"><span className="tabular">{list.length}</span> {list.length === 1 ? 'report' : 'reports'}{area ? ` in ${area}` : ' across Karachi'}</p>
          {filtered && <Button variant="ghost" size="sm" icon={FilterX} onClick={clear}>Clear filters</Button>}
        </div>
      </div>

      {list.length === 0 ? (
        <Card><EmptyState icon={SearchX} title="No reports match" action={<Button variant="secondary" onClick={clear}>Clear filters</Button>}>Try a wider area, or a different kind of problem.</EmptyState></Card>
      ) : (
        <ul className="grid gap-5">
          {list.slice(0, shown).map((r) => <li key={r.id}><Reveal from="below"><IncidentCard report={r} /></Reveal></li>)}
        </ul>
      )}
      {shown < list.length && <Button variant="secondary" className="mt-5 w-full" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, list.length - shown)} more</Button>}
      {list.length > 0 && shown >= list.length && <p className="mt-6 text-center text-small text-ink-3">You have reached the end.</p>}
    </div>
  )
}

export default function Feed() {
  const viewer = useViewer()
  const isCitizen = useSession((s) => s.role === 'citizen')
  return (
    <div className="mx-auto max-w-2xl xl:max-w-5xl">
      <PageHeader title="Home feed" description={viewer?.homeArea ? `What your neighbours are reporting, starting with ${viewer.homeArea}.` : 'What people across Karachi are reporting.'} aside={<DemoTag />} />
      <CommunityGate>
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-8">
          <div>{isCitizen && <ReportEntry viewer={viewer} />}<FeedList /></div>
          <Reveal from="right" className="grid items-start gap-5 md:max-xl:grid-cols-2 xl:sticky xl:top-22">
            {viewer ? <><NeedsYou key={viewer.id} viewer={viewer} /><YourAreas viewer={viewer} /></> : isCitizen && <GuestCard />}
          </Reveal>
        </div>
      </CommunityGate>
    </div>
  )
}
