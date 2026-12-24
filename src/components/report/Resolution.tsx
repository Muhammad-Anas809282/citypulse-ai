import { CircleCheck, Undo2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { commentProblem } from '@/domain/community'
import { disputeReasons } from '@/domain/report'
import type { Report } from '@/domain/types'
import { ease } from '@/lib/motion'
import { useCommunity } from '@/store/community'
import { useDepartment } from '@/store/directory'
import { toast } from '@/store/toast'
import { TimeAgo } from '../community/parts'
import { Button, Card, ChipGroup, Field, Textarea } from '../ui'
import { ResolvedEvidence } from './Timeline'

type Reason = (typeof disputeReasons)[number]

function Dispute({ report, onCancel }: { report: Report; onCancel: () => void }) {
  const answer = useCommunity((s) => s.answerResolution)
  const department = useDepartment(report.departmentId)
  const [reason, setReason] = useState<Reason>(disputeReasons[0])
  const [detail, setDetail] = useState('')
  const problem = detail.trim() ? commentProblem(detail) : null
  const send = () => {
    if (problem) return
    answer(report.id, false, [`${reason}.`, detail.trim()].filter(Boolean).join(' '))
    toast.info('Sent back', `${department?.shortName} has the report again, with your reason.`)
  }
  return (
    <div className="grid gap-4">
      <div>
        <p className="mb-2 text-small font-semibold">What did you find?</p>
        <ChipGroup single label="What did you find?" options={disputeReasons.map((r) => ({ value: r, label: r }))} value={[reason]} onValueChange={([r]) => r && setReason(r)} />
      </div>
      <Field label="Anything that would help the crew" optional error={problem ?? undefined}>
        <Textarea dir="auto" rows={3} value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="The new cover rocks when a car goes over it." />
      </Field>
      <div className="flex flex-wrap gap-2"><Button icon={Undo2} onClick={send}>Send it back</Button><Button variant="ghost" onClick={onCancel}>Cancel</Button></div>
    </div>
  )
}

/** The department has said "done". The person who reported it has the final word. */
export function ResolutionCard({ report }: { report: Report }) {
  const answer = useCommunity((s) => s.answerResolution)
  const department = useDepartment(report.departmentId)
  const [disputing, setDisputing] = useState(false)
  const event = [...report.history].reverse().find((e) => e.status === 'resolved')
  if (report.status !== 'resolved' || !event) return null
  const agree = () => {
    answer(report.id, true)
    toast.success('Closed. Thank you', 'Your answer is on the public record.')
  }
  return (
    <Card className="border-success sm:p-6">
      <h2 className="text-h2">Is it really fixed?</h2>
      <p className="mt-1 max-w-prose text-body text-ink-2">{department?.shortName} marked this as fixed <TimeAgo at={event.at} className="lowercase" />. Go and look if you can. It only closes when you agree.</p>
      <ResolvedEvidence report={report} event={event} className="mt-4" />
      {event.note && <p className="mt-3 max-w-prose text-body"><span className="font-semibold">{department?.shortName}: </span>{event.note}</p>}
      <div className="mt-5">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={String(disputing)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ duration: 0.22, ease: ease.out }}>
            {disputing ? <Dispute report={report} onCancel={() => setDisputing(false)} /> : (
              <div className="flex flex-wrap gap-2">
                <Button icon={CircleCheck} onClick={agree}>Yes, it is fixed</Button>
                <Button variant="secondary" onClick={() => setDisputing(true)}>No, not yet</Button>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </Card>
  )
}
