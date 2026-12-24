import { ArrowRight, ChevronLeft, Mail, Smartphone } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { signInDemo } from '@/app/demo'
import { Alert, Button, Field, Input } from '@/components/ui'
import { auth, formatPhone, isEmail, isMobile } from '@/data/auth'
import { NAME_LIMIT, nameProblem } from '@/domain/community'
import { ease } from '@/lib/motion'
import { isLive } from '@/lib/mode'
import { safeNext } from '@/lib/nextPath'
import { useCommunity } from '@/store/community'
import { reasonOf } from '@/store/keep'
import { usePlatform } from '@/store/platform'
import { useSession } from '@/store/session'
import { AuthLayout } from './AuthLayout'

type Step = 'phone' | 'code' | 'name'
const unreachable = 'We could not reach the platform. Check your connection, then try again.'
/** How someone is known here: the demo pretends to use a phone, and a live build writes to an email address. */
const way = isLive
  ? { label: 'Email address', bad: 'Enter an email address, such as name@example.com.', use: 'Use your email address.', known: 'Use the email address you joined with.', back: 'Use another address' }
  : { label: 'Mobile number', bad: 'Enter an 11-digit mobile number, such as 0300 1234567.', use: 'Use your mobile number.', known: 'Use the mobile number you joined with.', back: 'Use another number' }

function StepForm({ title, description, onSubmit, onBack, children }: { title: string; description: ReactNode; onSubmit: () => void; onBack?: () => void; children: ReactNode }) {
  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSubmit()
  }
  return (
    <motion.form
      noValidate
      onSubmit={submit}
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -16, transition: { duration: 0.12 } }}
      transition={{ duration: 0.28, ease: ease.out }}
    >
      {onBack && <Button variant="ghost" size="sm" icon={ChevronLeft} onClick={onBack} className="-ml-3 mb-3">{way.back}</Button>}
      <h1 className="text-h1">{title}</h1>
      <p className="mt-2 mb-6 text-[1.0625rem] leading-relaxed text-ink-2">{description}</p>
      {children}
    </motion.form>
  )
}

export default function SignIn() {
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const navigate = useNavigate()
  const { accountId, signIn, browseAsGuest } = useSession()
  const { createCitizen, status } = useCommunity()
  const signUps = usePlatform((s) => s.settings.signUps)
  const [step, setStep] = useState<Step>('phone')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [demoCode, setDemoCode] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  // New accounts continue to onboarding from there; RequireAccess decides.
  if (accountId) return <Navigate to={next} replace />

  const go = (to: Step) => {
    setError(undefined)
    setStep(to)
  }

  const sendCode = async () => {
    if (!(isLive ? isEmail(phone) : isMobile(phone))) return setError(way.bad)
    setBusy(true)
    const sent = await auth.requestCode(phone).catch((e: unknown) => reasonOf(e, unreachable))
    setBusy(false)
    if (typeof sent === 'string') return setError(sent)
    setDemoCode(sent.demoCode)
    setCode('')
    go('code')
  }

  const checkCode = async () => {
    if (!/^\d{6}$/.test(code.trim())) return setError('Enter all 6 digits.')
    setBusy(true)
    const result = await auth.verifyCode(phone, code).catch((e: unknown) => reasonOf(e, unreachable))
    setBusy(false)
    if (typeof result === 'string') return setError(result)
    if (!result.ok) return setError('That code does not match. Check it, or send a new one.')
    // The server has signed them in already. Their own things load once the session store says who it is.
    if (isLive && result.accountId) signIn(result.accountId)
    else if (result.accountId && useCommunity.getState().citizens.some((c) => c.id === result.accountId)) signIn(result.accountId)
    else if (!usePlatform.getState().settings.signUps) setError('New accounts are switched off for now. People who already have one can sign in.')
    else go('name')
  }

  const createAccount = async () => {
    const problem = nameProblem(name)
    if (problem) return setError(problem)
    if (!usePlatform.getState().settings.signUps) return setError('New accounts were switched off a moment ago. Please try again later.')
    setBusy(true)
    try {
      const citizen = await createCitizen(name)
      await auth.register(phone, citizen.id)
      signIn(citizen.id)
    } catch (e) {
      setBusy(false)
      setError(reasonOf(e, 'Your account could not be made just now. Your name is still here, so try again.'))
    }
  }

  return (
    <AuthLayout
      title="Sign in"
      aside={
        <>
          <p className="display-face max-w-[13ch] text-display text-balance">Put your street on the city’s list.</p>
          <p className="mt-4 max-w-md text-[1.0625rem] leading-relaxed text-side-ink-2">Back up what your neighbours report, and see which department has it.</p>
          <p className="mt-8 text-small text-side-ink-2 max-lg:hidden">{isLive ? 'Not run by any Karachi department.' : 'Demonstration platform with fictional people. Not run by any Karachi department.'}</p>
        </>
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {step === 'phone' && (
          <StepForm key="phone" title={signUps ? 'Sign in or join' : 'Sign in'} description={signUps ? `${way.use} If you are new, we will set you up in a minute.` : `${way.known} New accounts are switched off for now.`} onSubmit={sendCode}>
            <Field label={way.label} error={error} hint="Never shown to other people.">
              {isLive
                ? <Input icon={Mail} type="email" inputMode="email" autoComplete="email" spellCheck={false} placeholder="name@example.com" value={phone} onChange={(e) => { setPhone(e.target.value); setError(undefined) }} />
                : <Input icon={Smartphone} type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" value={phone} onChange={(e) => { setPhone(e.target.value); setError(undefined) }} />}
            </Field>
            <Button type="submit" size="lg" loading={busy} trailingIcon={ArrowRight} className="mt-5 w-full">Send code</Button>
            <div className="mt-8 border-t border-line pt-6">
              <h2 className="text-h3">Just exploring?</h2>
              <p className="mt-1 text-body text-ink-2">{isLive ? 'You can read every report without an account.' : 'Ayesha is a fictional resident of Gulshan-e-Iqbal with reports, replies and alerts already in place.'}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {!isLive && <Button variant="secondary" disabled={status !== 'ready'} onClick={signInDemo}>Continue as Ayesha</Button>}
                <Button variant={isLive ? 'secondary' : 'ghost'} onClick={() => { browseAsGuest(); navigate(next) }}>Look around without an account</Button>
              </div>
            </div>
            <p className="mt-8 text-body text-ink-2">Do you work at a department? <Link to="/staff/sign-in" className="rounded-sm font-semibold text-primary underline underline-offset-3">Staff sign-in</Link></p>
          </StepForm>
        )}
        {step === 'code' && (
          <StepForm key="code" title="Enter your code" description={isLive ? <>We sent a 6-digit code to <span className="font-semibold wrap-anywhere text-ink">{phone.trim()}</span>. It works for 5 minutes. If it does not arrive, look in your spam folder.</> : <>We made a 6-digit code for <span className="tabular font-semibold whitespace-nowrap text-ink">{formatPhone(phone)}</span>.</>} onSubmit={checkCode} onBack={() => go('phone')}>
            {(!isLive || demoCode) && <Alert title={isLive ? 'This is a test server, so no email was sent' : 'This is a demo, so no SMS was sent'} action={<Button size="sm" variant="secondary" onClick={() => { setCode(demoCode); setError(undefined) }}>Fill it in</Button>}>
              Your code is <span className="tabular font-semibold text-ink">{demoCode}</span>.
            </Alert>}
            <div className="mt-5">
              <Field label="6-digit code" error={error}>
                <Input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setError(undefined) }} className="tabular h-13 text-[1.375rem] tracking-[0.35em] sm:text-[1.375rem]" />
              </Field>
            </div>
            <Button type="submit" size="lg" loading={busy} className="mt-5 w-full">Continue</Button>
            <Button variant="ghost" className="mt-2 w-full" disabled={busy} onClick={sendCode}>Send a new code</Button>
          </StepForm>
        )}
        {step === 'name' && (
          <StepForm key="name" title="What should we call you?" description="Neighbours see this beside your comments. You can hide it later." onSubmit={createAccount}>
            <Field label="Your name" error={error}>
              <Input autoFocus autoComplete="name" maxLength={NAME_LIMIT + 10} value={name} onChange={(e) => { setName(e.target.value); setError(undefined) }} />
            </Field>
            <Button type="submit" size="lg" loading={busy} trailingIcon={ArrowRight} className="mt-5 w-full">Create my account</Button>
          </StepForm>
        )}
      </AnimatePresence>
    </AuthLayout>
  )
}
