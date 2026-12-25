import { ArrowRight, LogIn, Send } from 'lucide-react'
import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { targetText } from '@/domain/report'
import { composeReport, corrections, titleProblem, type Choices } from '@/domain/reporting'
import type { TriageField } from '@/domain/types'
import { useCommunity, useViewer } from '@/store/community'
import { useDepartment, useDirectory } from '@/store/directory'
import { useDraft } from '@/store/draft'
import { usePlatform } from '@/store/platform'
import { useViewerId } from '@/store/session'
import { toast } from '@/store/toast'
import { IncidentCard } from '../community/IncidentCard'
import { GUEST_AUTHOR } from '../community/parts'
import { useAccountGate } from '../community/useAccountGate'
import { Alert, Button, Card, Field, Input, Skeleton } from '../ui'
import { sentPath } from './paths'
import { WizardBody } from './WizardFrame'

const PinMap = lazy(() => import('../map/PinMap'))
const fieldName: Record<TriageField, string> = { category: 'the problem', severity: 'how serious it is', department: 'the department' }

function WhatNext({ choices, changed, unsure }: { choices: Choices; changed: TriageField[]; unsure: boolean }) {
  const department = useDepartment(choices.departmentId)
  const steps = [
    unsure ? 'The AI was not sure about it, so a moderator reads it before anyone else does.' : 'It is checked and published within moments.',
    `${department?.shortName} gets it, with a demo target of ${targetText(choices.severity)}.`,
    'You decide whether the repair worked. The report stays open until you do.',
  ]
  return (
    <Card>
      <h2 className="text-h3">When you send it</h2>
      <ol className="mt-3 grid gap-3">
        {steps.map((text, i) => <li key={text} className="flex gap-3 text-body text-ink-2"><span aria-hidden className="tabular grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-caption font-bold text-primary-ink">{i + 1}</span>{text}</li>)}
      </ol>
      {changed.length > 0 && <p className="mt-4 border-t border-line pt-3 text-small text-ink-3">You corrected the AI on {changed.map((f) => fieldName[f]).join(' and ')}. The correction is kept with the report.</p>}
    </Card>
  )
}

export function PreviewStep({ onBack, onLeave }: { onBack: () => void; onLeave: (path: string, after: () => void) => void }) {
  const draft = useDraft()
  const viewer = useViewer()
  const viewerId = useViewerId()
  const gate = useAccountGate()
  const submitReport = useCommunity((s) => s.submitReport)
  const categories = useDirectory((s) => s.categories)
  const { sure, newReports } = usePlatform((s) => s.settings)
  const [asked, setAsked] = useState(false)
  const [sending, setSending] = useState(false)
  const field = useRef<HTMLDivElement>(null)
  const [now] = useState(Date.now)
  const { triage, choices } = draft
  const ready = triage && choices?.category ? { triage, choices: choices as Choices } : null
  const preview = useMemo(() => ready && { ...composeReport(draft, ready.choices, ready.triage, categories, viewerId ?? GUEST_AUTHOR, now), id: 'preview' }, [draft, ready, categories, viewerId, now])
  if (!ready || !preview) return null
  const problem = titleProblem(ready.choices.title)

  const send = () => {
    if (problem) {
      setAsked(true)
      field.current?.querySelector('input')?.focus()
      return
    }
    gate('send this report', async () => {
      if (sending || !viewerId) return
      setSending(true)
      try {
        const report = await submitReport(composeReport(draft, ready.choices, ready.triage, categories, viewerId, Date.now()))
        onLeave(sentPath(report.id), draft.complete)
      } catch {
        setSending(false)
        toast.error('Your report was not sent', 'It is still saved here. Check your connection and try again.')
      }
    })
  }

  return (
    <WizardBody
      onBack={onBack}
      action={<Button size="lg" disabled={!newReports} icon={viewer ? Send : LogIn} trailingIcon={viewer ? undefined : ArrowRight} loading={sending} onClick={send}>{viewer ? 'Send report' : 'Sign in to send'}</Button>}
      aside={
        <>
          <WhatNext choices={ready.choices} changed={corrections(ready.triage, ready.choices, categories)} unsure={ready.triage.moderation.verdict === 'review' || (ready.triage.category?.confidence ?? 0) < sure} />
          <Card padded={false} className="overflow-hidden">
            <Suspense fallback={<Skeleton className="h-44 rounded-none" />}><PinMap position={preview.position} label={`Map showing ${preview.place}`} className="h-44 rounded-none border-0" /></Suspense>
            <p className="px-4 py-3 text-small text-ink-2"><strong className="text-ink">{preview.place}</strong>, <span className="whitespace-nowrap">{preview.area}</span></p>
          </Card>
        </>
      }
    >
      {!newReports && <div className="mb-5"><Alert tone="warning" title="New reports are switched off for now">Yours is saved on this device. You can send it as soon as they are back.</Alert></div>}
      <Card className="mb-5 sm:p-6">
        <div ref={field}>
          <Field label="Title" error={(asked && problem) || undefined} hint="Suggested by the demo AI. Change it if you can say it better.">
            <Input dir="auto" value={ready.choices.title} onChange={(e) => draft.choose({ title: e.target.value })} />
          </Field>
        </div>
      </Card>
      {/* The real feed card, so nothing changes between here and the feed. */}
      <div inert aria-label="Preview of your report"><IncidentCard report={preview} /></div>
      {viewer?.hideName && <p className="mt-3 text-small text-ink-3">Your name is hidden, so neighbours see your area instead.</p>}
    </WizardBody>
  )
}
