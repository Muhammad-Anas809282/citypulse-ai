import { Check, PencilLine, Phone, RefreshCw, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useRef, useState, type ReactNode } from 'react'
import type { Moderation } from '@/domain/reporting'
import { cn } from '@/lib/cn'
import { ease } from '@/lib/motion'
import { useDraft } from '@/store/draft'
import { Alert, Button, Card } from '../ui'
import { Duplicates } from './Duplicates'
import { Ledger } from './Ledger'
import { ScanNow, ScanStages } from './ScanStages'
import { ScanView } from './ScanView'
import { useTriage } from './useTriage'
import { WizardBody } from './WizardFrame'

const helplines = [
  { name: 'Rescue', number: '1122' },
  { name: 'Police', number: '15' },
  { name: 'Edhi Ambulance', number: '115' },
]

/** This app is slower than a phone call. Say so before anything else. */
const Emergency = () => (
  <Alert tone="critical" title="Is someone hurt or trapped right now?">
    <p>Call first. A report here is not an emergency call.</p>
    <div className="mt-2.5 flex flex-wrap gap-2">
      {helplines.map((h) => <Button key={h.number} asChild variant="secondary" size="sm" icon={Phone}><a href={`tel:${h.number}`}>{h.name} <span className="tabular">{h.number}</span></a></Button>)}
    </div>
  </Alert>
)

function ModerationNotice({ moderation, onEdit }: { moderation: Moderation; onEdit: () => void }) {
  const { verdict, checks } = moderation
  return (
    <div className="grid gap-3">
      {verdict === 'blocked' && <Alert tone="warning" title="Change your words before sending" action={<Button variant="secondary" size="sm" icon={PencilLine} onClick={onEdit}>Edit</Button>}>Reports are public and go to a department as written. Take out what is marked below.</Alert>}
      {verdict === 'review' && <Alert title="A person will read this first">The AI is not sure this is a city problem. You can still send it, and a moderator will decide.</Alert>}
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5">
        {checks.map((c) => (
          <li key={c.id} className={cn('flex items-center gap-1.5 text-small', c.ok ? 'text-ink-2' : 'font-semibold text-critical-ink')}>
            {c.ok ? <Check size={16} strokeWidth={3} aria-hidden className="text-success" /> : <X size={16} strokeWidth={3} aria-hidden />}{c.text}
          </li>
        ))}
      </ul>
    </div>
  )
}

const Arrive = ({ order, still, children }: { order: number; still: boolean; children: ReactNode }) => (
  <motion.div initial={still ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: order * 0.06, ease: ease.out }}>{children}</motion.div>
)

interface CheckStepProps {
  onBack: () => void
  onEdit: () => void
  onNext: () => void
  onLeave: (path: string, after: () => void) => void
}

export function CheckStep({ onBack, onEdit, onNext, onLeave }: CheckStepProps) {
  const draft = useDraft()
  const { triage, reading, failed, watched, retry } = useTriage()
  const [asked, setAsked] = useState(false)
  const ledger = useRef<HTMLDivElement>(null)

  if (failed) {
    return (
      <WizardBody onBack={onBack}>
        <Alert tone="critical" title="The check did not finish" action={<Button variant="secondary" size="sm" icon={RefreshCw} onClick={retry}>Try again</Button>}>Your report is saved on this device. Nothing has been sent.</Alert>
      </WizardBody>
    )
  }
  if (!triage || !draft.choices) {
    return (
      <WizardBody onBack={onBack}>
        <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <Card className="sm:p-6"><ScanNow done={reading.done} /><ScanView draft={draft} triage={reading.done.includes('classify') ? reading.triage : null} scanning /></Card>
          <Card className="sm:p-6"><ScanStages done={reading.done} triage={reading.triage} /></Card>
        </div>
      </WizardBody>
    )
  }

  const blocked = triage.moderation.verdict === 'blocked'
  const { choices } = draft
  const next = () => {
    if (choices.category) return onNext()
    setAsked(true)
    ledger.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }
  return (
    <WizardBody
      onBack={onBack}
      onNext={next}
      nextLabel="See the preview"
      action={blocked ? <Button size="lg" icon={PencilLine} onClick={onEdit}>Edit my words</Button> : undefined}
      aside={<Arrive order={2} still={!watched}><Card><ScanView draft={draft} triage={triage} scanning={false} /></Card></Arrive>}
    >
      <div role="status" className="sr-only">The check is finished.</div>
      <div className="grid gap-5">
        {triage.emergency && <Arrive order={0} still={!watched}><Emergency /></Arrive>}
        <Arrive order={0} still={!watched}><ModerationNotice moderation={triage.moderation} onEdit={onEdit} /></Arrive>
        {!blocked && triage.duplicates.length > 0 && <Arrive order={1} still={!watched}><Duplicates matches={triage.duplicates} onLeave={onLeave} /></Arrive>}
        {!blocked && (
          <Arrive order={2} still={!watched}>
            <div ref={ledger} className="scroll-mt-22">
              {asked && !choices.category && <div className="mb-3"><Alert tone="warning" title="Choose the problem to carry on">It decides which department gets the report.</Alert></div>}
              <Ledger triage={triage} choices={choices} />
            </div>
          </Arrive>
        )}
      </div>
    </WizardBody>
  )
}
