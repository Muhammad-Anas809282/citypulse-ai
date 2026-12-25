import { ArrowRight, Eye, EyeOff, MessageCircle, PauseCircle, PlayCircle, UserRoundX } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { OfficeGate, useOffice } from '@/components/admin/Office'
import { casePath } from '@/components/admin/paths'
import { usePages } from '@/components/admin/usePages'
import { useWaiting } from '@/components/admin/useWaiting'
import { plural } from '@/components/admin/words'
import { IncidentRow } from '@/components/community/IncidentRow'
import { TimeAgo } from '@/components/community/parts'
import { PageHeader } from '@/components/PageHeader'
import { cityData } from '@/data/source'
import { Alert, Avatar, Badge, Button, Card, ChipGroup, DemoTag, Drawer, EmptyState, Field, SearchInput, Segmented, Select, Skeleton, Table, Textarea } from '@/components/ui'
import { identify } from '@/domain/community'
import { isSuspended, reasonProblem, standingOf, type CitizenShow, type Standing } from '@/domain/platform'
import type { Citizen, Report } from '@/domain/types'
import { cn } from '@/lib/cn'
import { isLive } from '@/lib/mode'
import { monthOf } from '@/lib/time'
import { useLast } from '@/lib/useLast'
import { afterSaving, messageCitizen, notePrivateView, pauseCitizen, restoreCitizen } from '@/store/admin'
import { useCommunity } from '@/store/community'
import { useDirectory } from '@/store/directory'
import { toast } from '@/store/toast'

const ANY = 'any'
const pauses = [{ value: '1', label: '1 day' }, { value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: 'open', label: 'Until I lift it' }]

/** Citizens who hide their name are shown the way neighbours see them. */
const shownName = (c: Citizen) => identify(c, null).name
const turnedDown = (s: Standing) => s.refused + s.removed

function PauseForm({ citizen, name, close }: { citizen: Citizen; name: string; close: () => void }) {
  const [length, setLength] = useState('7')
  const [reason, setReason] = useState('')
  const [asked, setAsked] = useState(false)
  const problem = reasonProblem(reason) ?? undefined
  const send = () => {
    if (problem) return setAsked(true)
    if (pauseCitizen(citizen, length === 'open' ? null : Number(length), reason)) toast.info(`${name} is paused`, 'They can still read everything, and they have your reason.')
    close()
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); send() }} className="grid gap-4 rounded-md border border-line p-4">
      <ChipGroup single label="For how long" options={pauses} value={[length]} onValueChange={([v]) => v && setLength(v)} />
      <Field label="Reason" error={asked ? problem : undefined} hint="They will read this."><Textarea rows={2} className="min-h-18" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="You posted the same advert under several reports." /></Field>
      <div className="flex gap-2"><Button type="submit" size="sm" variant="danger" icon={PauseCircle}>Pause the account</Button><Button size="sm" variant="ghost" onClick={close}>Cancel</Button></div>
    </form>
  )
}

function MessageForm({ citizen, name, close }: { citizen: Citizen; name: string; close: () => void }) {
  const [body, setBody] = useState('')
  const [asked, setAsked] = useState(false)
  const problem = reasonProblem(body) ?? undefined
  const send = () => {
    if (problem) return setAsked(true)
    if (messageCitizen(citizen, body)) afterSaving(() => toast.success('Message sent', `${name} finds it under Notifications.`))
    close()
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); send() }} className="grid gap-4 rounded-md border border-line p-4">
      <Field label={`Message to ${name}`} error={asked ? problem : undefined} hint="It is signed “the moderators”."><Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Please keep comments about the problem, not about people." /></Field>
      <div className="flex gap-2"><Button type="submit" size="sm" icon={MessageCircle}>Send</Button><Button size="sm" variant="ghost" onClick={close}>Cancel</Button></div>
    </form>
  )
}

function Details({ citizen, standing }: { citizen: Citizen; standing: Standing }) {
  const { now, reports } = useOffice()
  const { cases } = useWaiting()
  /** The hidden name, once somebody asked for it. Forgotten when this closes. */
  const [seen, setSeen] = useState<string | null>(null)
  const [open, setOpen] = useState<'pause' | 'message' | null>(null)
  const name = seen ?? shownName(citizen)
  const paused = isSuspended(citizen, now)
  const waiting = cases.find((c) => (c.comment?.authorId ?? c.report.authorId) === citizen.id)
  /** A server also has the reports that are too old to be loaded here. */
  const [sent, setSent] = useState<Report[] | 'busy' | 'error' | null>(isLive ? 'busy' : null)
  useEffect(() => {
    if (!isLive) return
    let here = true
    cityData.loadCitizenReports(citizen.id).then((got) => here && setSent(got), () => here && setSent('error'))
    return () => { here = false }
  }, [citizen.id])
  const own = Array.isArray(sent) ? sent : reports.filter((r) => r.authorId === citizen.id).sort((a, b) => b.createdAt - a.createdAt)
  const facts: [string, number][] = [['Reports sent', standing.reports], ['Accepted by a department', standing.accepted], ['Turned down', standing.refused], ['Confirmed for others', standing.confirmed], ['Comments', standing.comments], ['Comments removed', standing.removed]]
  return (
    <div className="grid gap-6 pb-8">
      <div className="flex items-center gap-3"><Avatar name={citizen.hideName && !seen ? 'Resident' : (seen ?? citizen.name)} size="lg" className={cn(citizen.hideName && !seen && 'bg-sunken text-ink-2')} /><div className="min-w-0"><p className="text-h3 font-semibold">{name}</p><p className="text-small text-ink-3">{citizen.homeArea ?? 'No home area'}, joined in {monthOf(citizen.joinedAt)}</p></div></div>
      {citizen.hideName && !seen && <Alert title="This person hides their name" action={<Button size="sm" variant="secondary" icon={Eye} onClick={async () => setSeen(await notePrivateView(citizen))}>Show it</Button>}>Looking is written to the audit log.</Alert>}
      {paused && <Alert tone="warning" title={citizen.suspension!.until ? `Paused until ${new Date(citizen.suspension!.until).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : 'Paused until someone lifts it'}>{citizen.suspension!.reason}</Alert>}
      {waiting && <Alert title="Something of theirs waits for a decision" action={<Button asChild size="sm" variant="secondary"><Link to={casePath(waiting.id)}>Open it</Link></Button>}>{waiting.comment ? waiting.comment.body : waiting.report.title}</Alert>}
      <dl className="grid gap-2 text-body">{facts.map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="text-ink-3">{label}</dt><dd className="tabular font-semibold">{value}</dd></div>)}</dl>
      {open === 'pause' ? <PauseForm citizen={citizen} name={name} close={() => setOpen(null)} /> : open === 'message' ? <MessageForm citizen={citizen} name={name} close={() => setOpen(null)} /> : (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" icon={MessageCircle} onClick={() => setOpen('message')}>Send a message</Button>
          {paused ? <Button size="sm" icon={PlayCircle} onClick={() => { if (restoreCitizen(citizen)) afterSaving(() => toast.success(`${name} is active again`)) }}>Lift the pause</Button> : <Button size="sm" variant="ghost" icon={PauseCircle} onClick={() => setOpen('pause')}>Pause the account</Button>}
        </div>
      )}
      <section>
        <h3 className="text-h3">Reports</h3>
        {own.length ? <ul className="divide-y divide-line">{own.slice(0, 5).map((r) => <li key={r.id}><IncidentRow report={r} /></li>)}</ul> : sent === 'busy' ? <Skeleton className="mt-2 h-16" /> : <p className="mt-1 text-body text-ink-2">{sent === 'error' ? 'Their reports did not load. Close this and open it again.' : 'Nothing sent yet.'}</p>}
        {!citizen.hideName && <Button asChild size="sm" variant="ghost" trailingIcon={ArrowRight} className="mt-2 -ml-3"><Link to={`/citizen/people/${citizen.id}`}>Public profile</Link></Button>}
      </section>
    </div>
  )
}

function Screen() {
  const { citizens, reports, now } = useOffice()
  const { comments, engagement } = useCommunity()
  const { cases } = useWaiting()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const change = (key: string, value: string | null) =>
    setParams((p) => { const next = new URLSearchParams(p); if (value && value !== ANY && value !== 'all') next.set(key, value); else next.delete(key); return next }, { replace: true, preventScrollReset: true })
  const show: CitizenShow = (['look', 'paused'] as const).find((s) => s === params.get('show')) ?? 'all'
  const area = params.get('area') ?? ANY

  const everyArea = useDirectory((s) => s.areas)
  const filter = { words: query, area: area === ANY ? null : area, show }
  // A server has more people than this browser was given.
  const paged = usePages(JSON.stringify(filter), (cursor: string | null, limit) => cityData.pageCitizens(filter, cursor, limit), (page) => ({ rows: page.citizens, next: page.next }))
  const here = useMemo(() => citizens.map((c) => ({
    c, name: shownName(c), paused: isSuspended(c, now), standing: standingOf(c, { reports, comments, confirmed: engagement[c.id]?.confirmed ?? [] }),
    waiting: cases.some((x) => (x.comment?.authorId ?? x.report.authorId) === c.id),
  })).sort((a, b) => b.standing.lastSeen - a.standing.lastSeen), [citizens, reports, comments, engagement, cases, now])
  type Row = (typeof here)[number]
  const is: Record<CitizenShow, (r: Row) => boolean> = { all: () => true, look: (r) => r.waiting || turnedDown(r.standing) > 0, paused: (r) => r.paused }
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const got = paged?.rows
  const sent = useMemo(() => got?.map(({ citizen: c, standing }): Row => ({ c, name: shownName(c), paused: isSuspended(c, now), standing, waiting: cases.some((x) => (x.comment?.authorId ?? x.report.authorId) === c.id) })), [got, cases, now])
  const found = paged ? (sent ?? []) : here.filter((r) => is[show](r) && (area === ANY || r.c.homeArea === area) && words.every((w) => `${r.name} ${r.c.homeArea ?? ''}`.toLowerCase().includes(w)))
  const open = [...(sent ?? []), ...here].find((r) => r.c.id === params.get('citizen'))
  const panel = useLast(open)
  const count = (s: CitizenShow) => (paged ? paged.page?.counts[s] : here.filter(is[s]).length)
  const labels: Record<CitizenShow, string> = { all: 'All', look: 'Worth a look', paused: 'Paused' }
  const areas = paged ? [...everyArea].sort() : [...new Set(citizens.flatMap((c) => c.homeArea ?? []))].sort()
  return (
    <>
      <PageHeader title="Citizens" description={`${paged ? (paged.page ? `${plural(paged.page.counts.all, 'person', 'people')} on the platform. ` : '') : `${plural(citizens.length, 'person', 'people')} in this demo. `}Names that people hide stay hidden here too.`} aside={<DemoTag>Fictional people</DemoTag>} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0"><Segmented label="Show" options={(Object.keys(labels) as CitizenShow[]).map((s) => ({ value: s, label: `${labels[s]} ${count(s) ?? ''}`.trim() }))} value={show} onValueChange={(v) => change('show', v)} /></div>
        <SearchInput label="Search citizens" placeholder="Name or area" value={query} onValueChange={setQuery} className="w-full sm:w-60" />
        <Select label="Area" className="w-full sm:w-52" value={area} onValueChange={(v) => change('area', v)} options={[{ value: ANY, label: 'Every area' }, ...areas.map((a) => ({ value: a, label: a }))]} />
      </div>
      <Card padded={false} className="p-2">
        {found.length ? (
          <Table
            caption="Citizens"
            rows={found}
            rowKey={(r) => r.c.id}
            columns={[
              { key: 'name', header: 'Person', className: 'min-w-56', cell: ({ c, name }) => <button type="button" onClick={() => change('citizen', c.id)} className="hit relative flex items-center gap-3 rounded-sm text-left font-semibold hover:text-primary"><Avatar name={c.hideName ? 'Resident' : c.name} size="sm" className={cn(c.hideName && 'bg-sunken text-ink-2')} /><span>{name}{c.hideName && <EyeOff size={14} aria-label="Hides their name" className="ml-1.5 inline-block -translate-y-px text-ink-3" />}</span></button> },
              { key: 'area', header: 'Home area', className: 'whitespace-nowrap', cell: ({ c }) => c.homeArea ?? <span className="text-ink-3">Not set</span> },
              { key: 'reports', header: 'Reports', cell: ({ standing }) => <span className="tabular">{standing.reports}</span> },
              { key: 'comments', header: 'Comments', cell: ({ standing }) => <span className="tabular">{standing.comments}</span> },
              { key: 'down', header: 'Turned down', cell: ({ standing }) => <span className={cn('tabular', turnedDown(standing) ? 'font-semibold' : 'text-ink-3')}>{turnedDown(standing)}</span> },
              { key: 'seen', header: 'Last active', className: 'whitespace-nowrap', cell: ({ standing }) => <TimeAgo at={standing.lastSeen} className="text-ink-2" /> },
              { key: 'state', header: 'State', cell: ({ paused, waiting }) => (paused ? <Badge icon={PauseCircle}>Paused</Badge> : waiting ? <Badge tone="primary">Waiting for you</Badge> : <span className="text-small text-ink-3">Active</span>) },
            ]}
          />
        ) : paged && !paged.rows && paged.state === 'busy' ? <Skeleton className="h-72" />
          : paged?.state === 'error' ? <EmptyState icon={UserRoundX} title="The list did not load" action={<Button variant="secondary" onClick={paged.retry}>Try again</Button>}>Check your connection, then try again.</EmptyState>
          : <EmptyState icon={UserRoundX} title="Nobody matches" action={<Button variant="secondary" onClick={() => { setQuery(''); setParams({}, { replace: true }) }}>Show everyone</Button>}>Try fewer letters, or another area.</EmptyState>}
      </Card>
      {paged && paged.next !== null && <div className="mt-4 flex flex-wrap items-center gap-4"><Button variant="secondary" loading={paged.state === 'busy'} onClick={paged.more}>Show more</Button><p role="status" className="text-small text-ink-3">{found.length} of {paged.page?.total}</p></div>}
      <Drawer open={Boolean(open)} onOpenChange={(on) => !on && change('citizen', null)} title="Citizen">{panel && <Details key={panel.c.id} citizen={panel.c} standing={panel.standing} />}</Drawer>
    </>
  )
}

export default function Citizens() {
  return <OfficeGate><Screen /></OfficeGate>
}
