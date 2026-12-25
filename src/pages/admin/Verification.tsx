import { BadgeCheck, Check, CircleSlash, KeyRound, RefreshCw, TriangleAlert, X } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { OfficeGate, useOffice } from '@/components/admin/Office'
import { DeciderList } from '@/components/admin/parts'
import { useWaiting } from '@/components/admin/useWaiting'
import { checkText, plural } from '@/components/admin/words'
import { TimeAgo } from '@/components/community/parts'
import { PageHeader } from '@/components/PageHeader'
import { Alert, Avatar, Badge, Button, Card, DemoTag, Dialog, EmptyState, Field, Select, Skeleton, Table, Tabs, Textarea } from '@/components/ui'
import type { CityDataSource } from '@/data/source'
import { useCityData } from '@/data/useCityData'
import type { Official } from '@/domain/operations'
import { checkStaff, reasonProblem, type RosterLine, type StaffRequest } from '@/domain/platform'
import { cn } from '@/lib/cn'
import { isLive } from '@/lib/mode'
import { useLast } from '@/lib/useLast'
import { afterSaving, answerRequest, setAccess } from '@/store/admin'
import { usePlatform } from '@/store/platform'
import { toast } from '@/store/toast'

const askRoster = (source: CityDataSource) => source.listRoster()

function RequestCase({ request, roster }: { request: StaffRequest; roster: RosterLine[] }) {
  const { departments, staff, zones } = useOffice()
  const department = departments.find((d) => d.id === request.departmentId)
  const checks = checkStaff(request, department, roster, staff)
  const failed = checks.filter((c) => !c.ok)
  // Two people with one number would share a desk, so nobody can wave that through.
  const taken = checks.some((c) => c.id === 'unused' && !c.ok)
  const offices = zones.filter((z) => z.departmentId === request.departmentId)
  const [zoneId, setZone] = useState(offices[0]?.id ?? '')
  const [note, setNote] = useState('')
  const [asked, setAsked] = useState<'yes' | 'no' | null>(null)
  const needed = asked === 'no' || (asked === 'yes' && failed.length > 0)
  const problem = needed ? (reasonProblem(note) ?? undefined) : undefined
  const answer = (approved: boolean) => {
    if ((!approved || failed.length > 0) && reasonProblem(note)) return setAsked(approved ? 'yes' : 'no')
    if (!answerRequest(request, approved, note, zoneId)) return
    afterSaving(() => toast.success(approved ? `${request.name} can sign in` : 'Refused', approved ? `With ${request.staffNo}, from now on.` : 'Your reason is in the audit log.'))
  }
  return (
    <Card className="grid grid-cols-1 gap-5 sm:p-6">
      <div className="flex items-center gap-3"><Avatar name={request.name} size="lg" /><div><h2 className="text-h2">{request.name}</h2><p className="text-body text-ink-2">{request.title}, {department?.shortName}</p></div></div>
      <dl className="grid gap-x-8 gap-y-2 text-body sm:grid-cols-2">{[['Staff number', request.staffNo], ['Work email', request.email], ['Department', department?.name]].map(([label, value]) => <div key={label}><dt className="text-small text-ink-3">{label}</dt><dd className="font-semibold wrap-anywhere">{value}</dd></div>)}<div><dt className="text-small text-ink-3">Asked</dt><dd className="font-semibold"><TimeAgo at={request.at} /></dd></div></dl>
      <section aria-label="Checks">
        <h3 className="text-h3">What we can check</h3>
        <ul className="mt-2 divide-y divide-line border-y border-line">
          {checks.map((c) => (
            <li key={c.id} className="flex items-start gap-3 py-2.5">
              <span className={cn('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full', c.ok ? 'bg-success text-surface' : 'bg-critical text-on-critical')}>{c.ok ? <Check size={13} strokeWidth={3.5} aria-label="Yes" /> : <X size={13} strokeWidth={3.5} aria-label="No" />}</span>
              <span className="min-w-0"><span className="block text-small text-ink-3">{checkText[c.id]}</span><span className={cn('block text-body', !c.ok && 'font-semibold')}>{c.text}</span></span>
            </li>
          ))}
        </ul>
        {!isLive && <p className="mt-2 text-small text-ink-3">Compared with the demo staff lists. A real one would come from each department.</p>}
      </section>
      {failed.length > 0 && <Alert tone="warning" title={taken ? 'This number already belongs to someone' : `${plural(failed.length, 'check')} did not pass`}>{taken ? 'It cannot be approved. Refuse it, and ask the department which number is right.' : 'You can still approve it, if you have made sure in another way. Say how.'}</Alert>}
      <form onSubmit={(e) => e.preventDefault()} className="grid gap-4 border-t border-line pt-5">
        {!taken && <Field label="Home office" className="max-w-sm"><Select value={zoneId} onValueChange={setZone} options={offices.map((z) => ({ value: z.id, label: z.name }))} /></Field>}
        <Field label="Note" optional={failed.length === 0} error={problem} hint="Kept in the audit log."><Textarea rows={2} className="min-h-18" value={note} onChange={(e) => setNote(e.target.value)} placeholder={failed.length ? 'Checked by phone with the head office.' : ''} /></Field>
        <div className="flex flex-wrap gap-2"><Button icon={BadgeCheck} disabled={taken} onClick={() => answer(true)}>Give access</Button><Button variant="secondary" icon={CircleSlash} onClick={() => answer(false)}>Refuse</Button></div>
      </form>
    </Card>
  )
}

function StaffTable() {
  const { staff, officials, departments, zones } = useOffice()
  const [taking, setTaking] = useState<Official | null>(null)
  const takingName = useLast(taking)?.name
  const [note, setNote] = useState('')
  const [asked, setAsked] = useState(false)
  const problem = reasonProblem(note) ?? undefined
  const close = () => { setTaking(null); setNote(''); setAsked(false) }
  const take = () => {
    if (problem) return setAsked(true)
    if (setAccess(taking!, false, note)) toast.info('Access taken away', `${taking!.name} is signed out everywhere.`)
    close()
  }
  const active = (o: Official) => officials.some((x) => x.id === o.id)
  return (
    <Card padded={false} className="p-2">
      <Table
        caption="Department staff"
        rows={staff}
        rowKey={(o) => o.id}
        columns={[
          { key: 'name', header: 'Name', className: 'min-w-52', cell: (o) => <span className="flex items-center gap-2.5 font-semibold"><Avatar name={o.name} size="sm" />{o.name}</span> },
          { key: 'no', header: 'Staff number', cell: (o) => <span className="tabular whitespace-nowrap">{o.staffNo}</span> },
          { key: 'department', header: 'Department', className: 'min-w-44', cell: (o) => <><span className="block">{departments.find((d) => d.id === o.departmentId)?.shortName}</span><span className="block text-small text-ink-3">{zones.find((z) => z.id === o.zoneId)?.name}</span></> },
          { key: 'title', header: 'Post', className: 'min-w-40', cell: (o) => o.title },
          { key: 'state', header: 'Access', cell: (o) => (active(o) ? <Badge tone="success" icon={Check}>Can sign in</Badge> : <Badge icon={CircleSlash}>Taken away</Badge>) },
          { key: 'action', header: '', cell: (o) => (active(o) ? <Button size="sm" variant="ghost" onClick={() => setTaking(o)}>Take away<span className="sr-only"> access from {o.name}</span></Button> : <Button size="sm" variant="secondary" icon={KeyRound} onClick={() => { if (setAccess(o, true)) afterSaving(() => toast.success(`${o.name} can sign in again`)) }}>Give back</Button>) },
        ]}
      />
      <Dialog open={taking !== null} onOpenChange={(on) => !on && close()} title={`Take access away from ${takingName}?`} description="They are signed out at once. You can give it back later.">
        <form onSubmit={(e) => { e.preventDefault(); take() }} className="grid gap-5 pb-5">
          <Field label="Reason" error={asked ? problem : undefined} hint="Kept in the audit log."><Textarea rows={2} className="min-h-18" value={note} onChange={(e) => setNote(e.target.value)} placeholder="They have moved to another department." /></Field>
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={close}>Keep it</Button><Button type="submit" variant="danger">Take access away</Button></div>
        </form>
      </Dialog>
    </Card>
  )
}

function Screen() {
  const { departments, staff } = useOffice()
  const { requests } = useWaiting()
  const roster = useCityData(askRoster)
  const all = usePlatform((s) => s.requests)
  const [params, setParams] = useSearchParams()
  const open = requests.find((r) => r.id === params.get('request')) ?? requests[0]
  const answered = all.filter((r) => r.decision).sort((a, b) => b.decision!.at - a.decision!.at)
  const queue = open && roster.status !== 'ready' ? (
    roster.status === 'error'
      ? <Card><EmptyState icon={RefreshCw} title="The staff lists did not load">Nobody can be checked without them. Reload the page to try again.</EmptyState></Card>
      : <div role="status" aria-label="Loading the staff lists"><Skeleton className="h-72 rounded-lg" /></div>
  ) : open && roster.status === 'ready' ? (
    <DeciderList label="Requests" openId={open.id} onOpen={(id) => setParams({ request: id }, { replace: true, preventScrollReset: true })} entries={requests.map((r) => {
      const department = departments.find((d) => d.id === r.departmentId)
      const bad = checkStaff(r, department, roster.data, staff).filter((c) => !c.ok).length
      return { id: r.id, icon: BadgeCheck, at: r.at, title: r.name, body: `${r.title}, ${department?.shortName}`, facts: bad ? <Badge tone="moderate" icon={TriangleAlert}>{plural(bad, 'check')} failed</Badge> : <Badge tone="success" icon={Check}>All checks passed</Badge> }
    })}><RequestCase request={open} roster={roster.data} /></DeciderList>
  ) : <Card><EmptyState icon={BadgeCheck} title="Nobody is waiting">People who work at a department can ask for access from the staff sign-in page.</EmptyState></Card>
  const past = (
    <Card>{answered.length ? <ul className="-mt-4 divide-y divide-line">{answered.map((r) => <li key={r.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 py-3.5"><div className="min-w-0"><p className="text-body font-semibold">{r.name}, {departments.find((d) => d.id === r.departmentId)?.shortName}</p>{r.decision!.note && <p className="text-body text-ink-2">{r.decision!.note}</p>}<p className="text-small text-ink-3">{r.decision!.by}, <TimeAgo at={r.decision!.at} className="lowercase" /></p></div><Badge tone={r.decision!.approved ? 'success' : 'neutral'} icon={r.decision!.approved ? Check : CircleSlash}>{r.decision!.approved ? 'Let in' : 'Refused'}</Badge></li>)}</ul> : <EmptyState icon={BadgeCheck} title="No request has been answered yet">Your answers are listed here.</EmptyState>}</Card>
  )
  const tab = (['answered', 'staff'] as const).find((t) => t === params.get('tab')) ?? 'open'
  return (
    <>
      <PageHeader title="Official verification" description="Compare every request with the staff list before a desk opens." aside={<DemoTag>Fictional staff</DemoTag>} />
      <Tabs label="Verification" value={tab} onValueChange={(v) => setParams(v === 'open' ? {} : { tab: v }, { replace: true, preventScrollReset: true })} items={[{ value: 'open', label: 'Requests', count: requests.length, content: queue }, { value: 'staff', label: 'Who has access', count: staff.length, content: <StaffTable /> }, { value: 'answered', label: 'Answered', count: answered.length, content: past }]} />
    </>
  )
}

export default function Verification() {
  return <OfficeGate><Screen /></OfficeGate>
}
