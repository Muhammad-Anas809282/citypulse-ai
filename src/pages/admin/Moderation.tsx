import { Check, CircleSlash, FileQuestion, MessageSquareWarning, ShieldCheck, Trash2, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Marked } from '@/components/admin/Marked'
import { OfficeGate, useOffice } from '@/components/admin/Office'
import { DeciderList, ReportEvidence } from '@/components/admin/parts'
import { citizenPath } from '@/components/admin/paths'
import { useWaiting } from '@/components/admin/useWaiting'
import { caseTag, flagText, plural } from '@/components/admin/words'
import { reportPath, TimeAgo, useIdentity } from '@/components/community/parts'
import { PageHeader } from '@/components/PageHeader'
import { AiTag, Badge, Button, Card, ChipGroup, DemoTag, EmptyState, Field, Segmented, Select, SeverityBadge, severityIcon, Tabs, Textarea } from '@/components/ui'
import { decidedFlags, reasonProblem, standingOf, type ModerationCase } from '@/domain/platform'
import { severityMeta, severityOrder } from '@/domain/report'
import { ownerOf } from '@/domain/reporting'
import type { CategoryId, DepartmentId, Flag, Severity } from '@/domain/types'
import { monthOf } from '@/lib/time'
import { afterSaving, judgeComment, keepReport, passReport, refuseReport } from '@/store/admin'
import { useCommunity } from '@/store/community'
import { usePlatform } from '@/store/platform'
import { toast } from '@/store/toast'

const caseIcon: Record<ModerationCase['kind'], LucideIcon> = { held: FileQuestion, report: FileQuestion, comment: MessageSquareWarning }
const refusals = { report: ['Not a problem the city can fix.', 'This is an advert.', 'It is not true.', 'It insults someone.'], comment: ['It insults someone.', 'This is an advert.', 'It shows private details.', 'It is not true.'] }

function FlagLine({ flag }: { flag: Flag }) {
  const { name } = useIdentity(flag.by)
  const ai = flag.by === 'ai'
  return (
    <li className="py-2.5 first:pt-0 last:pb-0">
      <p className="flex flex-wrap items-center gap-2 text-body">{ai ? <AiTag /> : <Badge>{name}</Badge>}<span className="font-semibold">{flagText[flag.reason]}</span>{flag.confidence !== undefined && flag.confidence > 0 && <span className="tabular text-small text-ink-3">{Math.round(flag.confidence * 100)}% sure</span>}</p>
      {flag.note && <p className="mt-1 text-small text-ink-2">“{flag.note}”</p>}
      {flag.words && flag.words.length > 0 && <p className="mt-1 text-small text-ink-3">Because of {flag.words.map((w) => `“${w}”`).join(', ')}</p>}
    </li>
  )
}

/** Who wrote it, in numbers. A first mistake is not a habit. */
function Author({ id }: { id: string }) {
  const { reports, comments, engagement } = useCommunity()
  const citizen = useCommunity((s) => s.citizens.find((c) => c.id === id))
  const { name } = useIdentity(id)
  if (!citizen) return null
  const s = standingOf(citizen, { reports, comments, confirmed: engagement[id]?.confirmed ?? [] })
  return (
    <p className="text-small text-ink-2">
      <Link to={citizenPath(id)} className="rounded-sm font-semibold text-ink hover:text-primary">{name}</Link>. Joined in {monthOf(citizen.joinedAt)}, {plural(s.reports, 'report')}, {plural(s.comments, 'comment')}{s.removed + s.refused > 0 && <>, <span className="font-semibold text-ink">{s.removed + s.refused} turned down</span></>}.
    </p>
  )
}

function Refuse({ kind, onSend, onCancel, verb }: { kind: 'report' | 'comment'; onSend: (note: string) => void; onCancel: () => void; verb: string }) {
  const [note, setNote] = useState(refusals[kind][0]!)
  const [asked, setAsked] = useState(false)
  const problem = reasonProblem(note) ?? undefined
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (problem) return setAsked(true); onSend(note) }} className="grid gap-4">
      <ChipGroup single label="Reason" options={refusals[kind].map((r) => ({ value: r, label: r.replace(/\.$/, '') }))} value={refusals[kind].includes(note) ? [note] : []} onValueChange={([r]) => r && setNote(r)} />
      <Field label="What we tell them" error={asked ? problem : undefined}><Textarea rows={2} className="min-h-18" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="flex flex-wrap gap-2"><Button type="submit" variant="danger" icon={kind === 'comment' ? Trash2 : CircleSlash}>{verb}</Button><Button variant="ghost" onClick={onCancel}>Back</Button></div>
    </form>
  )
}

/** A report no department has seen. The moderator can correct what the AI and the citizen chose. */
function HeldCase({ item }: { item: ModerationCase }) {
  const { report } = item
  const { categories, departments } = useOffice()
  const [category, setCategory] = useState<CategoryId>(report.category)
  const [severity, setSeverity] = useState<Severity>(report.severity)
  const [departmentId, setDepartment] = useState<DepartmentId>(report.departmentId)
  const [refusing, setRefusing] = useState(false)
  const { triage } = report
  const office = departments.find((d) => d.id === departmentId)
  const guess = triage?.category ? categories.find((c) => c.id === triage.category)?.label : null
  const pass = () => {
    if (passReport(item, { category, severity, departmentId }, '')) afterSaving(() => toast.success(`Passed to ${office?.shortName}`, 'It is public now, and the citizen has been told.'))
  }
  return (
    <Card className="grid grid-cols-1 gap-5 sm:p-6">
      <div className="rounded-md bg-ai-soft p-3.5">
        <AiTag>Simulated AI</AiTag>
        <p className="mt-1.5 text-body">{guess ? <>It thought of <strong>{guess.toLowerCase()}</strong>, but was only {Math.round((triage?.confidence ?? 0) * 100)}% sure.</> : 'It could not match this to any kind of city problem.'} So nobody else has seen it yet.</p>
      </div>
      <ReportEvidence report={report} />
      <Author id={report.authorId} />
      <div className="border-t border-line pt-5">
        {refusing ? <Refuse kind="report" verb="Turn it down" onCancel={() => setRefusing(false)} onSend={(note) => { if (refuseReport(item, note)) toast.info('Turned down', 'Only its author can still see it, with your reason.') }} /> : (
          <div className="grid grid-cols-1 gap-4">
            <h3 className="text-h3">Is this a city problem?</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Problem"><Select value={category} onValueChange={(v) => { setCategory(v as CategoryId); setDepartment(ownerOf(v as CategoryId, categories)) }} options={categories.map((c) => ({ value: c.id, label: c.label }))} /></Field>
              <Field label="Goes to"><Select value={departmentId} onValueChange={(v) => setDepartment(v)} options={departments.map((d) => ({ value: d.id, label: d.shortName, detail: d.remit }))} /></Field>
            </div>
            <div><p className="mb-1.5 text-small font-semibold">How serious</p><div className="-mx-5 overflow-x-auto px-5 [scrollbar-width:none]"><Segmented label="How serious" options={severityOrder.map((s) => ({ value: s, label: severityMeta[s].label, icon: severityIcon[s] }))} value={severity} onValueChange={setSeverity} /></div></div>
            <div className="flex flex-wrap gap-2"><Button icon={ShieldCheck} onClick={pass}>Yes, send it to {office?.shortName}</Button><Button variant="secondary" icon={CircleSlash} onClick={() => setRefusing(true)}>No, turn it down</Button></div>
          </div>
        )}
      </div>
    </Card>
  )
}

function ReportCase({ item }: { item: ModerationCase }) {
  const [refusing, setRefusing] = useState(false)
  return (
    <Card className="grid grid-cols-1 gap-5 sm:p-6">
      <ul className="divide-y divide-line rounded-md bg-sunken p-3.5">{item.flags.map((f) => <FlagLine key={f.id} flag={f} />)}</ul>
      <ReportEvidence report={item.report} />
      <Author id={item.report.authorId} />
      <div className="border-t border-line pt-5">
        {refusing ? <Refuse kind="report" verb="Take it down" onCancel={() => setRefusing(false)} onSend={(note) => { if (refuseReport(item, note)) toast.info('Taken down', 'The citizen has your reason.') }} /> : (
          <div className="flex flex-wrap gap-2"><Button icon={Check} onClick={() => { if (keepReport(item)) afterSaving(() => toast.success('It stays', 'The report was not changed.')) }}>Nothing is wrong, keep it</Button><Button variant="secondary" icon={CircleSlash} onClick={() => setRefusing(true)}>Take it down</Button></div>
        )}
      </div>
    </Card>
  )
}

function CommentCase({ item }: { item: ModerationCase }) {
  const comment = item.comment!
  const [removing, setRemoving] = useState(false)
  return (
    <Card className="grid grid-cols-1 gap-5 sm:p-6">
      <ul className="divide-y divide-line rounded-md bg-sunken p-3.5">{item.flags.map((f) => <FlagLine key={f.id} flag={f} />)}</ul>
      <div>
        <blockquote className="border-l-3 border-line-strong pl-4 text-[1.0625rem] leading-relaxed"><p dir="auto"><Marked text={comment.body} words={item.flags.flatMap((f) => f.words ?? [])} /></p></blockquote>
        <p className="mt-3 text-small text-ink-3">Written <TimeAgo at={comment.createdAt} className="lowercase" /> under <Link to={`${reportPath(item.report.id)}#comments`} className="rounded-sm font-semibold text-ink-2 hover:text-primary">{item.report.title}</Link>. {comment.helpfulCount > 0 && `${plural(comment.helpfulCount, 'person', 'people')} found it helpful.`}</p>
        <div className="mt-2"><Author id={comment.authorId} /></div>
      </div>
      <div className="border-t border-line pt-5">
        {removing ? <Refuse kind="comment" verb="Remove it" onCancel={() => setRemoving(false)} onSend={(note) => { if (judgeComment(item, false, note)) toast.info('Comment removed', 'Its author has your reason.') }} /> : (
          <div className="flex flex-wrap gap-2"><Button icon={Check} onClick={() => { if (judgeComment(item, true)) afterSaving(() => toast.success('It stays', 'Nobody was told.')) }}>Keep it</Button><Button variant="secondary" icon={Trash2} onClick={() => setRemoving(true)}>Remove it</Button></div>
        )}
      </div>
    </Card>
  )
}

function Decided() {
  const flags = usePlatform((s) => s.flags)
  const { reports, comments } = useCommunity()
  const list = decidedFlags(flags)
  if (!list.length) return <EmptyState icon={ShieldCheck} title="No decisions yet">What you decide is listed here, with who decided and why.</EmptyState>
  return (
    <ul className="-mt-4 divide-y divide-line">
      {list.map((f) => {
        const comment = f.kind === 'comment' ? comments.find((c) => c.id === f.targetId) : undefined
        const report = reports.find((r) => r.id === (comment?.reportId ?? f.targetId))
        return (
          <li key={f.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 py-3.5">
            <div className="min-w-0 max-w-prose"><p className="text-body font-semibold">{comment ? `“${comment.body}”` : report?.title ?? f.targetId}</p><p className="text-small text-ink-3">{flagText[f.reason]}. {f.decision!.by}, <TimeAgo at={f.decision!.at} className="lowercase" />{f.decision!.note && `. “${f.decision!.note}”`}</p></div>
            <Badge tone={f.decision!.kept ? 'success' : 'neutral'} icon={f.decision!.kept ? Check : CircleSlash}>{f.decision!.kept ? (f.id.startsWith('held-') ? 'Let through' : 'Kept') : comment ? 'Removed' : 'Turned down'}</Badge>
          </li>
        )
      })}
    </ul>
  )
}

function Screen() {
  const { cases } = useWaiting()
  const decided = usePlatform((s) => decidedCount(s.flags))
  const [params, setParams] = useSearchParams()
  const open = cases.find((c) => c.id === params.get('case')) ?? cases[0]
  const queue = open ? (
    <DeciderList
      label="Cases"
      openId={open.id}
      onOpen={(id) => setParams({ case: id }, { replace: true, preventScrollReset: true })}
      entries={cases.map((c) => ({
        id: c.id, icon: caseIcon[c.kind], at: c.at, title: c.kind === 'comment' ? `“${c.comment!.body}”` : c.report.title, body: c.kind === 'held' ? c.report.body : flagText[c.flags[0]!.reason],
        facts: <><Badge tone={c.kind === 'held' ? 'primary' : 'neutral'}>{caseTag[c.kind]}</Badge>{c.kind !== 'comment' && <SeverityBadge level={c.report.severity} />}{c.flags.some((f) => f.by === 'ai') || c.kind === 'held' ? <AiTag>AI</AiTag> : null}</>,
      }))}
    >
      {open.kind === 'held' ? <HeldCase item={open} /> : open.kind === 'comment' ? <CommentCase item={open} /> : <ReportCase item={open} />}
    </DeciderList>
  ) : <Card><EmptyState icon={ShieldCheck} title="Nothing to moderate">The AI asks here when it is not sure, and so do citizens.</EmptyState></Card>
  return (
    <>
      <PageHeader title="Moderation queue" description="The AI only ever asks. A person decides, and says why." aside={<DemoTag />} />
      <Tabs headed label="Moderation" value={params.get('tab') === 'decided' ? 'decided' : 'open'} onValueChange={(v) => setParams(v === 'decided' ? { tab: v } : {}, { replace: true, preventScrollReset: true })} items={[{ value: 'open', label: 'To decide', count: cases.length, content: queue }, { value: 'decided', label: 'Decided', count: decided, content: <Card><Decided /></Card> }]} />
    </>
  )
}
const decidedCount = (flags: Flag[]) => flags.reduce((n, f) => n + Number(Boolean(f.decision)), 0)

export default function Moderation() {
  return <OfficeGate><Screen /></OfficeGate>
}
