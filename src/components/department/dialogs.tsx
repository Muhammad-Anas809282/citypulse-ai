import { BadgeCheck, CircleSlash, Send, Split, UserRoundCheck } from 'lucide-react'
import { RadioGroup } from 'radix-ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import { usualNotes } from '@/data/lifecycle'
import { usualInstructions } from '@/data/operations'
import { privateDetailIn } from '@/domain/community'
import { formatDistance } from '@/domain/geo'
import { declineReasons, loadOf, matchOfficers, noteProblem, passReasons, proofProblem, visitSlots, type OfficerMatch, type Slot } from '@/domain/operations'
import type { DepartmentId, MediaAsset } from '@/domain/types'
import { cn } from '@/lib/cn'
import { useCommunity } from '@/store/community'
import { useCategory, useDirectory } from '@/store/directory'
import { useOperations } from '@/store/operations'
import { toast } from '@/store/toast'
import { Avatar, Badge, Button, ChipGroup, Dialog, Field, Select, Textarea } from '../ui'
import { useDesk, type Job } from './Desk'
import { forgetFiles, ProofPicker } from './ProofPicker'
import { slotText } from './words'

interface Props {
  job: Job
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Public words follow the same rules as everyone else's. */
const publicProblem = (note: string) => {
  const detail = privateDetailIn(note)
  return noteProblem(note) ?? (detail && `Remove the ${detail}. This is public.`) ?? undefined
}

function OfficerOption({ match, best }: { match: OfficerMatch; best: boolean }) {
  const { officer, load, metres, skilled } = match
  const full = load >= officer.capacity
  return (
    <RadioGroup.Item
      value={officer.id}
      disabled={!officer.onShift}
      className="flex w-full items-center gap-3 rounded-md border border-line-strong bg-surface p-2.5 text-left transition-[border-color,background-color,scale] duration-150 ease-out hover:border-primary active:scale-[0.99] disabled:cursor-not-allowed disabled:border-line disabled:opacity-60 data-[state=checked]:border-primary data-[state=checked]:bg-primary-soft"
    >
      <Avatar name={officer.name} />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body font-semibold">{officer.name}{best && <Badge tone="primary" icon={UserRoundCheck}>Best match</Badge>}</span>
        <span className="mt-0.5 block text-small text-ink-2">{officer.post}{!skilled && '. Different trade'}</span>
      </span>
      <span className="shrink-0 text-right text-small leading-tight">
        <span className={cn('block font-semibold', full && 'text-critical-ink')}>{officer.onShift ? (load ? `${load} of ${officer.capacity} jobs` : 'Free now') : 'Off shift'}</span>
        <span className="tabular block text-ink-3">{formatDistance(metres)} away</span>
      </span>
    </RadioGroup.Item>
  )
}

/** Chooses who goes, when, and with what orders. For a new report it accepts it in the same step. */
export function AssignDialog({ job, open, onOpenChange }: Props) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={job.stage === 'new' ? 'Accept and send a crew' : job.stage === 'returned' ? 'Send a crew back' : job.order?.officerId ? 'Change the visit' : 'Choose an officer'}
      description="Ranked by trade, free time and distance."
    >
      {open && <AssignForm job={job} close={() => onOpenChange(false)} />}
    </Dialog>
  )
}

function AssignForm({ job, close }: { job: Job; close: () => void }) {
  const { report, order, stage } = job
  const { officers, jobs, now } = useDesk()
  const { accept, plan } = useOperations()
  const fresh = stage === 'new'
  const matches = useMemo(() => matchOfficers(report, officers, (id) => loadOf(id, jobs.filter((j) => j.report.id !== report.id))), [report, officers, jobs])
  const best = matches.find((m) => m.free && m.skilled)?.officer.id
  const [officerId, setOfficerId] = useState(order?.officerId && officers.find((o) => o.id === order.officerId)?.onShift ? order.officerId : (best ?? ''))
  const [slots] = useState(() => visitSlots(now))
  const [slot, setSlot] = useState<Slot['id']>('now')
  const [instructions, setInstructions] = useState(order?.instructions || usualInstructions[report.category])
  const [note, setNote] = useState(usualNotes[report.category].assigned)
  const [asked, setAsked] = useState(false)
  const officer = officers.find((o) => o.id === officerId)
  const problem = fresh ? publicProblem(note) : undefined
  const send = (withPlan: boolean) => {
    if (problem || (withPlan && !officer)) return setAsked(true)
    const visit = { officerId, plannedFor: slots.find((s) => s.id === slot)!.at, instructions: instructions.trim() }
    if (fresh) {
      if (!accept(report.id, note, withPlan ? visit : undefined)) return
      toast.success(withPlan ? `Accepted. ${officer!.name} is on it` : 'Accepted', withPlan ? 'The citizen has been told.' : 'It waits under Work orders until you choose an officer.')
    } else {
      plan(report.id, visit)
      toast.success(`${officer!.name} has the job`, 'The work order is on their list.')
    }
    close()
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(true) }} className="grid gap-5 pb-5">
      <RadioGroup.Root aria-label="Officer" value={officerId} onValueChange={setOfficerId} className="grid gap-2">
        {matches.map((m) => <OfficerOption key={m.officer.id} match={m} best={m.officer.id === best} />)}
      </RadioGroup.Root>
      {asked && !officer && <p role="alert" className="-mt-2 text-small text-critical-ink">Choose an officer who is on shift.</p>}
      <div>
        <p className="mb-2 text-small font-semibold">When should they arrive?</p>
        <ChipGroup single label="When should they arrive?" options={slots.map((s) => ({ value: s.id, label: slotText[s.id](s.at) }))} value={[slot]} onValueChange={([s]) => s && setSlot(s)} />
      </div>
      <Field label="Instructions for the crew" hint="Only your department sees this."><Textarea rows={3} value={instructions} maxLength={400} onChange={(e) => setInstructions(e.target.value)} /></Field>
      {fresh && <Field label="Message to the citizen" error={asked ? problem : undefined} hint="Posted on the public report."><Textarea rows={2} className="min-h-18" value={note} onChange={(e) => setNote(e.target.value)} /></Field>}
      <div className="flex flex-wrap justify-end gap-2">
        {fresh ? <Button variant="ghost" onClick={() => send(false)}>Accept, choose later</Button> : <Button variant="ghost" onClick={close}>Cancel</Button>}
        <Button type="submit" icon={Send}>{fresh ? 'Accept and send' : 'Save'}</Button>
      </div>
    </form>
  )
}

/** Hands a report to the department that should have it. */
export function PassDialog({ job, open, onOpenChange }: Props) {
  return <Dialog open={open} onOpenChange={onOpenChange} title="Pass it to another department" description="They get it with its photos, history and confirmations. The citizen is told.">{open && <PassForm job={job} close={() => onOpenChange(false)} />}</Dialog>
}

function PassForm({ job, close }: { job: Job; close: () => void }) {
  const { report } = job
  const { department } = useDesk()
  const departments = useDirectory((s) => s.departments)
  const owner = useCategory(report.category)?.departmentId
  const move = useCommunity((s) => s.moveReport)
  const [to, setTo] = useState<DepartmentId | ''>(owner && owner !== department.id ? owner : '')
  const [reason, setReason] = useState<(typeof passReasons)[number]>(passReasons[0])
  const [detail, setDetail] = useState('')
  const [asked, setAsked] = useState(false)
  const problem = publicProblem(detail)
  const send = () => {
    if (!to || problem) return setAsked(true)
    const target = departments.find((d) => d.id === to)!
    if (!move(report.id, { status: 'under_review', passedTo: to, note: `${reason}. ${detail.trim()}` })) return
    toast.success(`Passed to ${target.shortName}`, `${report.title} has left your queue.`)
    close()
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); send() }} className="grid gap-5 pb-5">
      <Field label="Department" error={asked && !to ? 'Choose where it should go.' : undefined}>
        <Select value={to || undefined} placeholder="Choose a department" onValueChange={(v) => setTo(v as DepartmentId)} options={departments.filter((d) => d.id !== department.id).map((d) => ({ value: d.id, label: d.name, detail: d.remit }))} />
      </Field>
      <div>
        <p className="mb-2 text-small font-semibold">Why?</p>
        <ChipGroup single label="Why?" options={passReasons.map((r) => ({ value: r, label: r }))} value={[reason]} onValueChange={([r]) => r && setReason(r)} />
      </div>
      <Field label="What should they know?" error={asked ? problem : undefined} hint="The citizen can read this too.">
        <Textarea rows={3} value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="The pipe is sound. The water comes from the broken road drain." />
      </Field>
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={close}>Cancel</Button><Button type="submit" icon={Split}>Pass it on</Button></div>
    </form>
  )
}

/** Turns a report down. The citizen always gets a reason in words. */
export function DeclineDialog({ job, open, onOpenChange }: Props) {
  return <Dialog open={open} onOpenChange={onOpenChange} title="Do not accept this report?" description="It closes for everyone who confirmed it. This cannot be undone here.">{open && <DeclineForm job={job} close={() => onOpenChange(false)} />}</Dialog>
}

function DeclineForm({ job, close }: { job: Job; close: () => void }) {
  const { report } = job
  const move = useCommunity((s) => s.moveReport)
  const [reason, setReason] = useState<(typeof declineReasons)[number]>(declineReasons[0])
  const [detail, setDetail] = useState('')
  const [asked, setAsked] = useState(false)
  const problem = publicProblem(detail)
  const send = () => {
    if (problem) return setAsked(true)
    if (!move(report.id, { status: 'rejected', note: `${reason}. ${detail.trim()}` })) return
    toast.info('Not accepted', 'The person who reported it has your reason.')
    close()
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); send() }} className="grid gap-5 pb-5">
      <div>
        <p className="mb-2 text-small font-semibold">Why?</p>
        <ChipGroup single label="Why?" options={declineReasons.map((r) => ({ value: r, label: r }))} value={[reason]} onValueChange={([r]) => r && setReason(r)} />
      </div>
      <Field label="Tell the citizen what they can do" error={asked ? problem : undefined} hint="Posted on the public report.">
        <Textarea rows={3} value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="Please send a photo that shows the street sign, so a crew can find it." />
      </Field>
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={close}>Keep it</Button><Button type="submit" variant="danger" icon={CircleSlash}>Do not accept</Button></div>
    </form>
  )
}

/** Says the work is done, with proof. The citizen decides whether that is true. */
export function FinishDialog({ job, open, onOpenChange }: Props) {
  return <Dialog open={open} onOpenChange={onOpenChange} title="Show that it is fixed" description="The person who reported it compares your photo with theirs. It closes only when they agree.">{open && <FinishForm job={job} close={() => onOpenChange(false)} />}</Dialog>
}

function FinishForm({ job, close }: { job: Job; close: () => void }) {
  const { report } = job
  const finish = useOperations((s) => s.finish)
  const [proof, setProof] = useState<MediaAsset[]>([])
  const [note, setNote] = useState(usualNotes[report.category].resolved)
  const [asked, setAsked] = useState(false)
  // However the dialog closes, photos that were not used are not kept.
  const unused = useRef<MediaAsset[]>([])
  useEffect(() => {
    unused.current = proof
  })
  useEffect(() => () => forgetFiles(unused.current), [])
  const [photoProblem, noteIssue] = [proofProblem(proof) ?? undefined, publicProblem(note)]
  const send = () => {
    if (photoProblem || noteIssue) return setAsked(true)
    if (!finish(report.id, note, proof)) return
    setProof([])
    unused.current = []
    toast.success('Marked as fixed', 'It now waits for the citizen’s answer.')
    close()
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); send() }} className="grid gap-5 pb-5">
      <div><p className="mb-2 text-small font-semibold">Photo of the finished work</p><ProofPicker report={report} media={proof} onChange={setProof} error={asked ? photoProblem : undefined} /></div>
      <Field label="What was done" error={asked ? noteIssue : undefined} hint="Posted on the public report."><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={close}>Cancel</Button><Button type="submit" icon={BadgeCheck}>Mark as fixed</Button></div>
    </form>
  )
}
