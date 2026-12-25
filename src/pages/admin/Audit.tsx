import { BadgeCheck, Download, FlaskConical, SearchX, ShieldAlert, ShieldCheck } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { AuditLine } from '@/components/admin/AuditLine'
import { OfficeGate, useOffice } from '@/components/admin/Office'
import { usePages } from '@/components/admin/usePages'
import { areaText, plural } from '@/components/admin/words'
import { saveCsv } from '@/components/department/figures'
import { PageHeader } from '@/components/PageHeader'
import { cityData } from '@/data/source'
import { Alert, Button, Card, CardHeader, DemoTag, EmptyState, SearchInput, Segmented, Select, Skeleton } from '@/components/ui'
import { brokenAt, filterAudit, workEntries, type AuditArea, type AuditEntry, type AuditFilter } from '@/domain/audit'
import { toCsv } from '@/domain/performance'
import { isToday } from '@/lib/time'
import { usePlatform } from '@/store/platform'
import { toast } from '@/store/toast'

const ServerSeal = import.meta.env.VITE_DATA_MODE === 'live' ? lazy(() => import('@/components/admin/ServerSeal')) : null

const ANY = 'any'
const PAGE = 25
const spans = [{ value: '1', label: 'Today' }, { value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: 'all', label: 'Everything' }] as const
type Span = (typeof spans)[number]['value']
/** A file longer than this is for a database, not for a spreadsheet. */
const MOST_PAGES = 50

/** Everything a server has for these filters, for the file. `whole` is false when that was too much. */
async function everyEntry(filter: AuditFilter): Promise<{ entries: AuditEntry[]; whole: boolean }> {
  const entries: AuditEntry[] = []
  let cursor: number | null = null
  for (let n = 0; n < MOST_PAGES; n++) {
    const page = await cityData.pageAudit(filter, cursor, 100)
    entries.push(...(page?.entries ?? []))
    cursor = page?.next ?? null
    if (cursor === null) return { entries, whole: true }
  }
  return { entries, whole: false }
}

/** Shows that the log would notice. It works on a copy, so the real one is never touched. */
function Seal({ log }: { log: AuditEntry[] }) {
  const [result, setResult] = useState<{ broken: AuditEntry | null; tried: boolean } | null>(null)
  const middle = log[log.length >> 1]
  const tamper = () => {
    const copy = log.map((e) => (e === middle ? { ...e, actor: 'Someone else' } : e))
    setResult({ broken: brokenAt(copy), tried: true })
  }
  return (
    <Card>
      <CardHeader title="Can this log be trusted?" description="Every decision is sealed to the one before it, so a change anywhere breaks the chain." className="mb-3" />
      {result && (
        <div className="mb-3">
          {result.broken ? <Alert tone="critical" title={result.tried ? 'The change was noticed' : 'An entry was changed'}>{result.tried ? 'On a copy, we gave one decision to someone else. ' : ''}The chain breaks at “{result.broken.action}”.</Alert> : <Alert tone="success" title={`All ${log.length} entries are as they were written`}>Checked just now.</Alert>}
        </div>
      )}
      <div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" icon={result && !result.broken ? ShieldCheck : BadgeCheck} onClick={() => setResult({ broken: brokenAt(log), tried: false })}>Check the log</Button><Button size="sm" variant="ghost" icon={middle ? FlaskConical : ShieldAlert} onClick={tamper}>Try to change one</Button></div>
      <p className="mt-3 text-small text-ink-3">A demo of the idea. A real log is sealed and stored on a server that nobody here can edit.</p>
    </Card>
  )
}

function Screen() {
  const { reports, departments, now } = useOffice()
  const log = usePlatform((s) => s.audit)
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const [shown, setShown] = useState(PAGE)
  const change = (key: string, value: string | null) => {
    setShown(PAGE)
    setParams((p) => { const next = new URLSearchParams(p); if (value && value !== ANY) next.set(key, value); else next.delete(key); return next }, { replace: true, preventScrollReset: true })
  }
  const all = useMemo(() => [...log, ...workEntries(reports, departments)], [log, reports, departments])
  const area = (Object.keys(areaText) as AuditArea[]).find((a) => a === params.get('area')) ?? null
  const actors = [...new Set(all.map((e) => e.actor))].sort()
  const actor = actors.find((a) => a === params.get('who')) ?? null
  const span: Span = spans.find((s) => s.value === params.get('days'))?.value ?? '7'
  const filter: AuditFilter = useMemo(() => ({ area, actor, days: span === 'all' ? null : Number(span), words: query }), [area, actor, span, query])
  // A server has more than what is loaded here. What departments did is read from the reports either way.
  const paged = usePages(JSON.stringify(filter), (cursor: number | null, limit) => cityData.pageAudit(filter, cursor, limit), (page) => ({ rows: page.entries, next: page.next }))
  const [sent, next] = [paged?.rows, paged?.next ?? null]
  const rows = useMemo(() => {
    if (!sent) return filterAudit(all, filter, now)
    const oldest = next === null ? 0 : (sent.at(-1)?.at ?? 0)
    // Older work waits for the older decisions, or the days would fill up out of order.
    return filterAudit([...sent, ...workEntries(reports, departments).filter((e) => e.at >= oldest)], filter, now)
  }, [sent, next, all, reports, departments, filter, now])
  const [saving, setSaving] = useState(false)
  const days = useMemo(() => {
    const groups = new Map<string, AuditEntry[]>()
    for (const e of rows.slice(0, shown)) groups.set(new Date(e.at).toDateString(), [...(groups.get(new Date(e.at).toDateString()) ?? []), e])
    return [...groups.values()]
  }, [rows, shown])
  const dayName = (at: number) => (isToday(at, now) ? 'Today' : isToday(at, now - 86_400_000) ? 'Yesterday' : new Date(at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))
  const download = async () => {
    let [list, whole] = [rows, true]
    if (paged) {
      setSaving(true)
      try {
        const every = await everyEntry(filter)
        whole = every.whole
        list = filterAudit([...every.entries, ...workEntries(reports, departments)], filter, now)
      } catch {
        return void toast.error('The file was not made', 'Check your connection, then try again.')
      } finally {
        setSaving(false)
      }
    }
    saveCsv(`citypulse-audit-${new Date(now).toISOString().slice(0, 10)}.csv`, toCsv([['When', 'Who', 'Area', 'What', 'About', 'Number', 'Reason', 'Changes'], ...list.map((e) => [new Date(e.at).toISOString(), e.actor, areaText[e.area].label, e.action, e.target?.label ?? '', e.target?.id ?? '', e.note ?? '', (e.changes ?? []).map((c) => `${c.label}: ${c.before} > ${c.after}`).join('; ')])]))
    toast.success('Audit log downloaded', whole ? `${plural(list.length, 'entry', 'entries')}, as filtered.` : `The newest ${list.length} entries. Choose a shorter period for the rest.`)
  }
  return (
    <>
      <PageHeader title="Audit log" description="Who did what, when and why. Entries are added by the actions themselves, and nobody can remove one." aside={<div className="flex flex-wrap items-center gap-3"><DemoTag /><Button variant="secondary" size="sm" icon={Download} disabled={!rows.length} loading={saving} onClick={() => void download()}>Download CSV</Button></div>} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0"><Segmented label="Period" options={[...spans]} value={span} onValueChange={(v) => change('days', v === '7' ? null : v)} /></div>
        <SearchInput label="Search the log" placeholder="Name, report or reason" value={query} onValueChange={(v) => { setQuery(v); setShown(PAGE) }} className="w-full sm:w-60" />
        <Select label="Kind" className="w-full sm:w-52" value={area ?? ANY} onValueChange={(v) => change('area', v)} options={[{ value: ANY, label: 'Every kind' }, ...(Object.keys(areaText) as AuditArea[]).map((a) => ({ value: a, label: areaText[a].label }))]} />
        <Select label="Who" className="w-full sm:w-52" value={actor ?? ANY} onValueChange={(v) => change('who', v)} options={[{ value: ANY, label: 'Everyone' }, ...actors.map((a) => ({ value: a, label: a }))]} />
      </div>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 grid-cols-1 gap-6">
          <p role="status" className="text-small text-ink-3">{paged?.state === 'error' ? 'The server did not answer. These are the entries that are here.' : next === null ? plural(rows.length, 'entry', 'entries') : `The newest ${rows.length} entries. There are more.`}</p>
          {paged && !paged.rows && paged.state === 'busy' && <Skeleton className="h-72 rounded-lg" />}
          {days.map((entries) => (
            <section key={entries[0]!.at} aria-label={dayName(entries[0]!.at)}>
              <h2 className="mb-2 text-h3">{dayName(entries[0]!.at)}</h2>
              <Card padded={false}><ul className="divide-y divide-line">{entries.map((e) => <li key={e.id} className="px-4 py-3.5 sm:px-5"><AuditLine entry={e} /></li>)}</ul></Card>
            </section>
          ))}
          {!rows.length && (!paged || (paged.rows && paged.state === 'ready')) && <Card><EmptyState icon={SearchX} title="Nothing matches" action={<Button variant="secondary" onClick={() => { setQuery(''); setParams({ days: 'all' }, { replace: true }) }}>Show everything</Button>}>Try a longer period, or fewer words.</EmptyState></Card>}
          {paged?.state === 'error' && <Button variant="secondary" onClick={paged.retry}>Try again</Button>}
          {(rows.length > shown || next !== null) && <Button variant="secondary" loading={rows.length <= shown && paged?.state === 'busy'} onClick={() => { setShown(shown + PAGE); if (rows.length < shown + 2 * PAGE) paged?.more() }}>{rows.length > shown ? `Show ${Math.min(PAGE, rows.length - shown)} more` : 'Show more'}</Button>}
        </div>
        <div className="xl:sticky xl:top-22">{ServerSeal ? <Suspense fallback={null}><ServerSeal /></Suspense> : <Seal log={log} />}</div>
      </div>
    </>
  )
}

export default function Audit() {
  return <OfficeGate><Screen /></OfficeGate>
}
