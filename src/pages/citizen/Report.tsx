import { CloudCheck, LoaderCircle, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { CommunityGate } from '@/components/community/parts'
import { PageHeader } from '@/components/PageHeader'
import { CheckStep } from '@/components/report/CheckStep'
import { EvidenceStep } from '@/components/report/EvidenceStep'
import { LocationStep } from '@/components/report/LocationStep'
import { wizardPath } from '@/components/report/paths'
import { isLive } from '@/lib/mode'
import { PreviewStep } from '@/components/report/PreviewStep'
import { WizardProgress } from '@/components/report/WizardFrame'
import { Button, Dialog, DialogClose } from '@/components/ui'
import { draftKey, furthestStep, wizardSteps, type WizardStep } from '@/domain/reporting'
import { draftStarted, useDraft } from '@/store/draft'
import { useViewerId } from '@/store/session'

const headings: Record<WizardStep, { title: string; description: string }> = {
  evidence: { title: 'What is wrong?', description: 'A photo and one or two sentences are enough. The rest is worked out for you.' },
  location: { title: 'Where is it?', description: 'Put the pin on the problem, then name something nearby that a driver would know.' },
  check: { title: 'Check the details', description: `${isLive ? 'The AI' : 'A simulated AI'} reads your report and suggests who should fix it. You have the last word.` },
  preview: { title: 'Ready to send?', description: 'This is exactly what neighbours and the department will see.' },
}

function StartAgain() {
  const discard = useDraft((s) => s.discard)
  const navigate = useNavigate()
  return (
    <Dialog
      title="Start again?"
      description="This deletes the photos and words in this draft. It cannot be undone."
      trigger={<Button variant="ghost" size="sm" icon={RotateCcw}>Start again</Button>}
      footer={
        <>
          <DialogClose><Button variant="secondary">Keep my draft</Button></DialogClose>
          <DialogClose><Button variant="danger" onClick={() => { discard(); navigate(wizardPath(), { replace: true, flushSync: true }) }}>Delete draft</Button></DialogClose>
        </>
      }
    />
  )
}

function Wizard() {
  const draft = useDraft()
  const viewerId = useViewerId()
  const { claim } = draft
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState(false)
  useEffect(() => claim(viewerId), [claim, viewerId])

  const checked = draft.checkedKey === draftKey(draft) && draft.triage?.moderation.verdict !== 'blocked' && Boolean(draft.choices?.category)
  const furthest = wizardSteps.indexOf(furthestStep(draft, checked))
  const asked = wizardSteps.indexOf(params.get('step') as WizardStep)
  const step = wizardSteps[Math.min(Math.max(0, asked), furthest)]!

  // Steps live in the address, so the browser's Back button does what people expect.
  // flushSync: the router treats address changes as low priority, and the draft must never run ahead of the step.
  const open = (to: WizardStep) => setParams({ step: to }, { flushSync: true })
  const leave = (path: string, after: () => void) => {
    setLeaving(true)
    after()
    navigate(path)
  }
  if (leaving) return <div role="status" aria-label="Opening your report" className="grid min-h-80 place-items-center"><LoaderCircle size={28} aria-hidden className="animate-spin text-primary [animation-duration:600ms]" /></div>

  return (
    <>
      <WizardProgress step={step} onOpen={open} />
      <PageHeader
        key={step}
        {...headings[step]}
        aside={draftStarted(draft) && <div className="flex items-center gap-2"><span className="inline-flex items-center gap-1.5 text-small text-ink-3"><CloudCheck size={16} aria-hidden />Saved on this device</span><StartAgain /></div>}
      />
      {step === 'evidence' && <EvidenceStep onNext={() => open('location')} />}
      {step === 'location' && <LocationStep onBack={() => open('evidence')} onNext={() => open('check')} />}
      {step === 'check' && <CheckStep onBack={() => open('location')} onEdit={() => open('evidence')} onNext={() => open('preview')} onLeave={leave} />}
      {step === 'preview' && <PreviewStep onBack={() => open('check')} onLeave={leave} />}
    </>
  )
}

export default function Report() {
  return <div className="mx-auto max-w-2xl xl:max-w-5xl"><CommunityGate><Wizard /></CommunityGate></div>
}
