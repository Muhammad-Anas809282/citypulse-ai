import { ArrowRight, Check, ChevronLeft, Copy, IdCard, ShieldCheck } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { Alert, Avatar, Button, Field, Input } from '@/components/ui'
import { isStaffNo, normaliseStaffNo, staffAuth, type StaffVerified } from '@/data/auth'
import { copyText } from '@/lib/clipboard'
import { isLive } from '@/lib/mode'
import { ease } from '@/lib/motion'
import { safeNext } from '@/lib/nextPath'
import { useAdminPerson, useDirectory, useOfficial } from '@/store/directory'
import { reasonOf } from '@/store/keep'
import { usePlatform } from '@/store/platform'
import { useSession } from '@/store/session'
import { AuthLayout } from './AuthLayout'

function StepForm({ title, description, onSubmit, onBack, children }: { title: string; description: ReactNode; onSubmit: () => void; onBack?: () => void; children: ReactNode }) {
  return (
    <motion.form noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit() }} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16, transition: { duration: 0.12 } }} transition={{ duration: 0.28, ease: ease.out }}>
      {onBack && <Button variant="ghost" size="sm" icon={ChevronLeft} onClick={onBack} className="-ml-3 mb-3">Use another staff number</Button>}
      <h1 className="text-h1">{title}</h1>
      <p className="mt-2 mb-6 text-[1.0625rem] leading-relaxed text-ink-2">{description}</p>
      {children}
    </motion.form>
  )
}

const unreachable = 'We could not reach the platform. Check your connection, then try again.'
const home = { official: '/department/overview', admin: '/admin/overview' }
/** Where to go after signing in: the page that was asked for, unless it belongs to the other kind of desk. */
const landing = (next: string | null, role: keyof typeof home) => {
  const asked = safeNext(next, home[role])
  return asked.startsWith(role === 'admin' ? '/department' : '/admin') ? home[role] : asked
}

/** The way in for department staff and administrators. Nobody can simply join from here: they ask, and an administrator checks. */
export default function StaffSignIn() {
  const [params] = useSearchParams()
  const next = params.get('next')
  const navigate = useNavigate()
  const { signInStaff, signInAdmin, setRole } = useSession()
  const official = useOfficial()
  const admin = useAdminPerson()
  const staffHours = usePlatform((s) => s.settings.staffHours)
  const { officials, departments, admins } = useDirectory()
  const [step, setStep] = useState<'number' | 'code' | 'phone'>('number')
  const [staffNo, setStaffNo] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState({ demoCode: '', to: '' })
  /** An administrator's second step. `secret` is there only while they set up their authenticator app. */
  const [phone, setPhone] = useState<{ secret: string; link: string } | null>(null)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  // Signing in while someone else is at the desk means changing places, not going back.
  if ((official || admin) && !params.has('switch')) return <Navigate to={landing(next, admin ? 'admin' : 'official')} replace />

  const enter = (id: string) => {
    signInStaff(id)
    void navigate(landing(next, 'official'), { replace: true })
  }
  const enterAdmin = (id: string) => {
    signInAdmin(id)
    void navigate(landing(next, 'admin'), { replace: true })
  }
  const sendCode = async () => {
    if (!isStaffNo(staffNo)) return setError('Enter the number on your staff card, such as KWSC-1042.')
    setBusy(true)
    const result = await staffAuth.requestCode(isLive ? normaliseStaffNo(staffNo) : staffNo).catch((e: unknown) => reasonOf(e, unreachable))
    setBusy(false)
    if (typeof result === 'string') return setError(result)
    if (!result.ok) return setError(result.revoked ? 'Access for this staff number was taken away. Speak to your administrator.' : 'We do not know that staff number. You can ask for access below.')
    setSent({ demoCode: result.demoCode, to: result.sentTo })
    setCode('')
    setError(undefined)
    setStep('code')
  }
  const checkCode = async () => {
    if (!/^\d{6}$/.test(code.trim())) return setError('Enter all 6 digits.')
    setBusy(true)
    const result = await staffAuth.verifyCode(isLive ? normaliseStaffNo(staffNo) : staffNo, code).catch((e: unknown) => reasonOf(e, unreachable))
    setBusy(false)
    if (typeof result === 'string') return setError(result)
    if (result.ok && 'next' in result) return askForPhone(result.next)
    answer(result)
  }
  const answer = (result: Exclude<StaffVerified, { next: unknown }>) => {
    if (result.ok) return 'adminId' in result ? enterAdmin(result.adminId) : enter(result.officialId)
    setError(result.left ? `That code does not match. ${result.left} ${result.left === 1 ? 'try' : 'tries'} left.` : 'That code no longer works. Send a new one.')
  }
  const askForPhone = async (next: 'totp' | 'enrol') => {
    setBusy(true)
    const setup = next === 'enrol' ? await staffAuth.startPhone!().catch((e: unknown) => reasonOf(e, unreachable)) : null
    setBusy(false)
    if (typeof setup === 'string') return setError(setup)
    setPhone(setup)
    setCode('')
    setError(undefined)
    setStep('phone')
  }
  const checkPhone = async () => {
    if (!/^\d{6}$/.test(code.trim())) return setError('Enter all 6 digits.')
    setBusy(true)
    const result = await staffAuth.verifyPhone!(code, phone !== null).catch((e: unknown) => reasonOf(e, unreachable))
    setBusy(false)
    if (typeof result === 'string') return setError(result)
    if (result.ok && 'next' in result) return
    if (!result.ok && !result.left) {
      // Three wrong ones end it. The way back is a new code by email.
      setStep('number')
      return setError('That did not work three times. Start again with a new code.')
    }
    answer(result)
  }

  return (
    <AuthLayout
      title="Staff sign-in"
      aside={
        <>
          <p className="display-face max-w-[14ch] text-display text-balance">Every report ends at someone’s desk.</p>
          <p className="mt-4 max-w-md text-[1.0625rem] leading-relaxed text-side-ink-2">Take it on, send a crew, and show the street that it is fixed.</p>
          <p className="mt-8 text-small text-side-ink-2 max-lg:hidden">{isLive ? 'Not run by any Karachi department.' : 'Demonstration platform with fictional staff. Not run by any Karachi department.'}</p>
        </>
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {step === 'number' ? (
          <StepForm key="number" title="Staff sign-in" description="For people who work at a Karachi department, and for administrators. We send a code to your work email." onSubmit={sendCode}>
            <Field label="Staff number" error={error} hint="It is printed on your staff card.">
              <Input icon={IdCard} autoCapitalize="characters" autoComplete="username" spellCheck={false} placeholder="KWSC-1042" value={staffNo} onChange={(e) => { setStaffNo(e.target.value); setError(undefined) }} />
            </Field>
            <Button type="submit" size="lg" loading={busy} trailingIcon={ArrowRight} className="mt-5 w-full">Send code</Button>
            <p className="mt-4 text-body text-ink-2">New here? <Link to="/staff/request" className="rounded-sm font-semibold text-primary underline underline-offset-3">Ask for access</Link></p>
            {!isLive && <div className="mt-8 border-t border-line pt-6">
              <h2 className="text-h3">Just exploring?</h2>
              <p className="mt-1 text-body text-ink-2">Take a fictional person’s desk. Each official runs a different department, and an administrator runs the platform.</p>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {officials.map((o) => (
                  <li key={o.id}>
                    <button type="button" onClick={() => enter(o.id)} className="flex w-full items-center gap-3 rounded-md border border-line-strong bg-surface p-2.5 text-left transition-[border-color,scale] duration-150 ease-out hover:border-primary active:scale-[0.98]">
                      <Avatar name={o.name} />
                      <span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-body font-semibold">{departments.find((d) => d.id === o.departmentId)?.shortName}</span><span className="block truncate text-small text-ink-3">{o.name}</span></span>
                      {official?.id === o.id && <Check size={17} aria-label="Signed in" className="text-primary" />}
                    </button>
                  </li>
                ))}
              </ul>
              <ul className="mt-2 grid gap-2 border-t border-line pt-4 sm:grid-cols-2">
                {admins.map((a) => (
                  <li key={a.id}>
                    <button type="button" onClick={() => enterAdmin(a.id)} className="flex w-full items-center gap-3 rounded-md border border-line-strong bg-surface p-2.5 text-left transition-[border-color,scale] duration-150 ease-out hover:border-primary active:scale-[0.98]">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-on-primary"><ShieldCheck size={18} aria-hidden /></span>
                      <span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-body font-semibold">{a.title}</span><span className="block truncate text-small text-ink-3">{a.name}</span></span>
                      {admin?.id === a.id && <Check size={17} aria-label="Signed in" className="text-primary" />}
                    </button>
                  </li>
                ))}
              </ul>
            </div>}
            <p className="mt-8 text-body text-ink-2">Here to report a problem? <Link to="/sign-in" onClick={() => setRole('citizen')} className="rounded-sm font-semibold text-primary underline underline-offset-3">Citizen sign-in</Link></p>
          </StepForm>
        ) : step === 'phone' ? (
          <StepForm key="phone" title={phone ? 'Set up your authenticator' : 'Enter the code on your phone'} description={phone ? 'Administrators also sign in with an authenticator app. Add CityPulse AI to yours with this key, then enter the code it shows.' : 'Open your authenticator app and enter the code it shows for CityPulse AI.'} onSubmit={checkPhone} onBack={() => { setStep('number'); setError(undefined) }}>
            {phone && (
              <div className="rounded-md border border-line-strong bg-surface p-4">
                <p className="text-small font-semibold">Your key</p>
                <p className="tabular mt-1 text-body font-semibold wrap-anywhere text-ink">{phone.secret.match(/.{1,4}/g)!.join(' ')}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" icon={Copy} onClick={() => void copyText(phone.secret, 'the key')}>Copy the key</Button>
                  <Button asChild size="sm" variant="ghost"><a href={phone.link}>Open my authenticator app</a></Button>
                </div>
                <p className="mt-3 text-small text-ink-3">It is shown once. Anyone who has it can make your codes, so keep it to yourself.</p>
              </div>
            )}
            <div className="mt-5">
              <Field label="6-digit code" error={error}>
                <Input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setError(undefined) }} className="tabular h-13 text-[1.375rem] tracking-[0.35em] sm:text-[1.375rem]" />
              </Field>
            </div>
            <Button type="submit" size="lg" loading={busy} className="mt-5 w-full">Sign in</Button>
          </StepForm>
        ) : (
          <StepForm key="code" title="Enter your code" description={<>We {isLive ? 'sent' : 'made'} a 6-digit code for <span className="font-semibold whitespace-nowrap text-ink">{normaliseStaffNo(staffNo)}</span>, {isLive ? 'to' : 'for'} <span className="whitespace-nowrap">{sent.to}</span>.{isLive && ' It works for 5 minutes.'}</>} onSubmit={checkCode} onBack={() => { setStep('number'); setError(undefined) }}>
            {(!isLive || sent.demoCode) && <Alert title={isLive ? 'This is a test server, so no email was sent' : 'This is a demo, so no email was sent'} action={<Button size="sm" variant="secondary" onClick={() => { setCode(sent.demoCode); setError(undefined) }}>Fill it in</Button>}>
              Your code is <span className="tabular font-semibold text-ink">{sent.demoCode}</span>. It works for 5 minutes.
            </Alert>}
            <div className="mt-5">
              <Field label="6-digit code" error={error}>
                <Input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setError(undefined) }} className="tabular h-13 text-[1.375rem] tracking-[0.35em] sm:text-[1.375rem]" />
              </Field>
            </div>
            <Button type="submit" size="lg" loading={busy} className="mt-5 w-full">Sign in</Button>
            <Button variant="ghost" className="mt-2 w-full" disabled={busy} onClick={sendCode}>Send a new code</Button>
            <p className="mt-6 text-small text-ink-3">You are signed out after {staffHours} hours, or when you leave the desk and sign out yourself.</p>
          </StepForm>
        )}
      </AnimatePresence>
    </AuthLayout>
  )
}
