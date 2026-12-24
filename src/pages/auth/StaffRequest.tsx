import { ArrowRight, BadgeCheck, ChevronLeft, ShieldCheck, WandSparkles } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { signInDemoAdmin } from '@/app/demo'
import { Alert, Button, Field, Input, Select } from '@/components/ui'
import { normaliseStaffNo } from '@/data/auth'
import { demoApplicant } from '@/data/platform'
import { staffRequestProblems } from '@/domain/platform'
import type { DepartmentId } from '@/domain/types'
import { isLive } from '@/lib/mode'
import { askForAccess } from '@/store/admin'
import { useDirectory } from '@/store/directory'
import { reasonOf } from '@/store/keep'
import { toast } from '@/store/toast'
import { AuthLayout } from './AuthLayout'

const blank = { name: '', staffNo: '', email: '', title: '', departmentId: '' as DepartmentId }

/** Asking to be let in. Nothing opens until an administrator has compared this with the staff list. */
export default function StaffRequest() {
  const departments = useDirectory((s) => s.departments)
  const staff = useDirectory((s) => s.staff)
  const navigate = useNavigate()
  const [form, setForm] = useState(blank)
  const [asked, setAsked] = useState(false)
  const [state, setState] = useState<'writing' | 'sending' | 'sent'>('writing')
  const set = (key: keyof typeof blank) => (value: string) => setForm((f) => ({ ...f, [key]: value }))
  const request = { ...form, staffNo: normaliseStaffNo(form.staffNo), email: form.email.trim(), name: form.name.trim(), title: form.title.trim() }
  const problems = asked ? staffRequestProblems(request) : {}
  const demoFree = !isLive && !staff.some((o) => o.staffNo === demoApplicant.staffNo)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (Object.keys(staffRequestProblems(request)).length) return setAsked(true)
    setState('sending')
    try {
      await askForAccess(request)
      setState('sent')
    } catch (error) {
      setState('writing')
      toast.error('Your request was not sent', reasonOf(error, 'Check your connection and try again.'))
    }
  }
  return (
    <AuthLayout
      title="Ask for access"
      steady
      aside={<><p className="display-face max-w-[14ch] text-display text-balance">The keys go to people we have checked.</p><p className="mt-4 max-w-md text-[1.0625rem] leading-relaxed text-side-ink-2">An administrator compares your details with your department’s staff list before a desk opens.</p></>}
    >
      {state === 'sent' ? (
        <div role="status">
          <BadgeCheck size={36} strokeWidth={1.7} aria-hidden className="text-success" />
          <h1 className="mt-4 text-h1">We have your request</h1>
          <p className="mt-2 text-[1.0625rem] leading-relaxed text-ink-2">An administrator will check it. Once they agree, sign in with <span className="font-semibold whitespace-nowrap text-ink">{request.staffNo}</span>.</p>
          {!isLive && <div className="mt-6"><Alert title="This is a demo" action={<Button size="sm" variant="secondary" icon={ShieldCheck} onClick={() => { signInDemoAdmin(); navigate('/admin/verification') }}>Answer it yourself</Button>}>Take the administrator’s place and check the request you just sent.</Alert></div>}
          <Button asChild variant="ghost" className="mt-4 -ml-4"><Link to="/staff/sign-in">Back to staff sign-in</Link></Button>
        </div>
      ) : (
        <form noValidate onSubmit={submit}>
          <Button asChild variant="ghost" size="sm" icon={ChevronLeft} className="-ml-3 mb-3"><Link to="/staff/sign-in">Staff sign-in</Link></Button>
          <h1 className="text-h1">Ask for access</h1>
          <p className="mt-2 mb-6 text-[1.0625rem] leading-relaxed text-ink-2">Use the details your department knows you by.</p>
          <div className="grid gap-5">
            <Field label="Department" error={problems.departmentId}><Select value={form.departmentId || undefined} placeholder="Choose your department" onValueChange={set('departmentId')} options={departments.map((d) => ({ value: d.id, label: d.name, detail: d.remit }))} /></Field>
            <Field label="Full name" error={problems.name}><Input autoComplete="name" value={form.name} onChange={(e) => set('name')(e.target.value)} /></Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Staff number" error={problems.staffNo}><Input autoCapitalize="characters" spellCheck={false} placeholder="KWSC-1042" value={form.staffNo} onChange={(e) => set('staffNo')(e.target.value)} /></Field>
              <Field label="What you do there" error={problems.title}><Input value={form.title} onChange={(e) => set('title')(e.target.value)} placeholder="Water supply desk" /></Field>
            </div>
            <Field label="Work email" error={problems.email} hint="An address at your department is checked faster."><Input type="email" autoComplete="email" value={form.email} onChange={(e) => set('email')(e.target.value)} /></Field>
          </div>
          <Button type="submit" size="lg" loading={state === 'sending'} trailingIcon={ArrowRight} className="mt-6 w-full">Send request</Button>
          {demoFree && <Button variant="ghost" icon={WandSparkles} className="mt-2 w-full" onClick={() => setForm(demoApplicant)}>Fill in a fictional applicant</Button>}
        </form>
      )}
    </AuthLayout>
  )
}
