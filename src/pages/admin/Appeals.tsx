import { ArrowRight, Building2, RotateCcw, Scale, UserRound } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { OfficeGate, useOffice } from '@/components/admin/Office'
import { DeciderList, ReportEvidence } from '@/components/admin/parts'
import { useWaiting } from '@/components/admin/useWaiting'
import { TimeAgo, useIdentity } from '@/components/community/parts'
import { UserText } from '@/components/community/UserText'
import { PageHeader } from '@/components/PageHeader'
import { Badge, Button, Card, DemoTag, EmptyState, Field, Segmented, Select, Tabs, Textarea } from '@/components/ui'
import { reasonProblem, refusalOf, type Appeal } from '@/domain/platform'
import type { DepartmentId } from '@/domain/types'
import { afterSaving, answerAppeal } from '@/store/admin'
import { usePlatform } from '@/store/platform'
import { toast } from '@/store/toast'

function AppealCase({ appeal }: { appeal: Appeal }) {
  const { reports, departments } = useOffice()
  const report = reports.find((r) => r.id === appeal.reportId)
  const { name } = useIdentity(appeal.citizenId)
  const [answer, setAnswer] = useState<'reopen' | 'keep'>('reopen')
  const [to, setTo] = useState<DepartmentId>(report?.departmentId ?? '')
  const [note, setNote] = useState('')
  const [asked, setAsked] = useState(false)
  const problem = reasonProblem(note) ?? undefined
  if (!report) return null
  const refusal = refusalOf(report)
  const office = (id: string | undefined) => departments.find((d) => d.id === id)?.shortName ?? 'A moderator'
  const send = () => {
    if (problem) return setAsked(true)
    const reopened = answer === 'reopen'
    if (!answerAppeal(appeal, reopened, note, to)) return
    afterSaving(() => toast.success(reopened ? `Reopened, with ${office(to)}` : 'The decision stands', `${name} has your answer.`))
  }
  return (
    <Card className="grid grid-cols-1 gap-5 sm:p-6">
      {/* The two sides next to each other, given the same room. */}
      <div className="grid gap-3 md:grid-cols-2">
        <section className="rounded-md bg-sunken p-4"><h3 className="flex items-center gap-2 text-small font-semibold text-ink-2"><Building2 size={16} aria-hidden />{office(refusal?.by)} decided</h3><p className="mt-2 text-body">{refusal?.note ?? 'No reason was given.'}</p>{refusal && <p className="mt-2 text-small text-ink-3"><TimeAgo at={refusal.at} /></p>}</section>
        <section className="rounded-md bg-primary-soft p-4"><h3 className="flex items-center gap-2 text-small font-semibold text-primary-ink"><UserRound size={16} aria-hidden />{name} says</h3><UserText className="mt-2 text-body">{appeal.body}</UserText><p className="mt-2 text-small text-ink-3"><TimeAgo at={appeal.at} /></p></section>
      </div>
      <ReportEvidence report={report} />
      <form onSubmit={(e) => { e.preventDefault(); send() }} className="grid gap-4 border-t border-line pt-5">
        <div><Segmented label="Your answer" options={[{ value: 'reopen', label: 'Open it again', icon: RotateCcw }, { value: 'keep', label: 'Keep the decision', icon: Scale }]} value={answer} onValueChange={setAnswer} /></div>
        {answer === 'reopen' && <Field label="Goes to" hint={to !== report.departmentId ? 'Another department will look at it with fresh eyes.' : undefined} className="max-w-sm"><Select value={to} onValueChange={(v) => setTo(v)} options={departments.map((d) => ({ value: d.id, label: d.shortName, detail: d.remit }))} /></Field>}
        <Field label="Why" error={asked ? problem : undefined} hint={answer === 'reopen' ? 'The department and the citizen both read this.' : 'The citizen reads this. They cannot appeal again.'}><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={answer === 'reopen' ? 'The kiosk stands on public land. Please inspect it again.' : 'We checked the land record. The footpath there belongs to the shop.'} /></Field>
        <div><Button type="submit" trailingIcon={ArrowRight}>Send the answer</Button></div>
      </form>
    </Card>
  )
}

function Answered() {
  const { reports } = useOffice()
  const list = usePlatform((s) => s.appeals).filter((a) => a.decision).sort((a, b) => b.decision!.at - a.decision!.at)
  if (!list.length) return <EmptyState icon={Scale} title="No appeal has been answered yet">Your answers are listed here.</EmptyState>
  return (
    <ul className="-mt-4 divide-y divide-line">
      {list.map((a) => (
        <li key={a.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 py-3.5">
          <div className="min-w-0 max-w-prose"><p className="text-body font-semibold">{reports.find((r) => r.id === a.reportId)?.title ?? a.reportId}</p><p className="mt-0.5 text-body text-ink-2">{a.decision!.note}</p><p className="mt-0.5 text-small text-ink-3">{a.decision!.by}, <TimeAgo at={a.decision!.at} className="lowercase" /></p></div>
          <Badge tone={a.decision!.reopened ? 'success' : 'neutral'} icon={a.decision!.reopened ? RotateCcw : Scale}>{a.decision!.reopened ? 'Opened again' : 'Decision kept'}</Badge>
        </li>
      ))}
    </ul>
  )
}

function Screen() {
  const { reports } = useOffice()
  const { appeals } = useWaiting()
  const answered = usePlatform((s) => s.appeals.length) - appeals.length
  const [params, setParams] = useSearchParams()
  const open = appeals.find((a) => a.id === params.get('appeal')) ?? appeals[0]
  const queue = open ? (
    <DeciderList
      label="Appeals"
      openId={open.id}
      onOpen={(id) => setParams({ appeal: id }, { replace: true, preventScrollReset: true })}
      entries={appeals.map((a) => {
        const report = reports.find((r) => r.id === a.reportId)
        return { id: a.id, icon: Scale, at: a.at, title: report?.title ?? a.reportId, body: a.body, facts: report && <Badge>{report.area}</Badge> }
      })}
    >
      <AppealCase appeal={open} />
    </DeciderList>
  ) : <Card><EmptyState icon={Scale} title="No appeals">When a department turns a report down, its author can ask for a second look here.</EmptyState></Card>
  return (
    <>
      <PageHeader title="Appeals" description="A second look, by someone who did not make the first decision." aside={<DemoTag />} />
      <Tabs headed label="Appeals" value={params.get('tab') === 'answered' ? 'answered' : 'open'} onValueChange={(v) => setParams(v === 'answered' ? { tab: v } : {}, { replace: true, preventScrollReset: true })} items={[{ value: 'open', label: 'To answer', count: appeals.length, content: queue }, { value: 'answered', label: 'Answered', count: answered, content: <Card><Answered /></Card> }]} />
    </>
  )
}

export default function Appeals() {
  return <OfficeGate><Screen /></OfficeGate>
}
