import { CircleSlash, Scale } from 'lucide-react'
import { useState } from 'react'
import { APPEAL_DAYS, mayAppeal, reasonProblem, refusalOf } from '@/domain/platform'
import type { Report } from '@/domain/types'
import { useNow } from '@/lib/time'
import { sendAppeal } from '@/store/admin'
import { useDirectory } from '@/store/directory'
import { usePlatform } from '@/store/platform'
import { useViewerId } from '@/store/session'
import { toast } from '@/store/toast'
import { TimeAgo } from '../community/parts'
import { Button, Card, Field, Textarea } from '../ui'

/** The report was turned down. Says why, and gives the person who sent it one second look. */
export function RefusalCard({ report }: { report: Report }) {
  const viewerId = useViewerId()
  const appeals = usePlatform((s) => s.appeals)
  const departments = useDirectory((s) => s.departments)
  const now = useNow()
  const [writing, setWriting] = useState(false)
  const [body, setBody] = useState('')
  const [asked, setAsked] = useState(false)
  const refusal = refusalOf(report)
  if (report.status !== 'rejected' || !refusal) return null
  const who = departments.find((d) => d.id === refusal.by)?.shortName ?? 'A moderator'
  const appeal = appeals.find((a) => a.reportId === report.id && a.at >= refusal.at)
  const problem = reasonProblem(body) ?? undefined
  const send = () => {
    if (problem || !viewerId) return setAsked(true)
    sendAppeal({ reportId: report.id, citizenId: viewerId, body })
    toast.success('Your appeal is in', 'An administrator, not the department, will read it.')
  }
  return (
    <Card className="border-line-strong sm:p-6">
      <h2 className="flex items-center gap-2 text-h2"><CircleSlash size={21} aria-hidden className="shrink-0 text-ink-3" />{who} did not accept this</h2>
      {refusal.note && <blockquote className="mt-3 max-w-prose rounded-md bg-sunken px-3.5 py-3 text-body">{refusal.note}</blockquote>}
      {appeal ? (
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-body font-semibold">{appeal.decision ? 'We looked again, and the decision stands' : 'You asked for a second look'}</p>
          <p className="mt-0.5 text-small text-ink-3">{appeal.decision ? <TimeAgo at={appeal.decision.at} /> : <>Sent <TimeAgo at={appeal.at} className="lowercase" />. An administrator will answer.</>}</p>
          <p className="mt-2 max-w-prose text-body text-ink-2">{appeal.decision?.note ?? appeal.body}</p>
        </div>
      ) : mayAppeal(report, appeals, viewerId, now) ? writing ? (
        <form onSubmit={(e) => { e.preventDefault(); send() }} className="mt-5 grid gap-4">
          <Field label="What did they miss?" error={asked ? problem : undefined} hint="Name a place or a fact that settles it."><Textarea dir="auto" rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="The pole number is 0417. It stands beside the tailor’s shop." /></Field>
          <div className="flex flex-wrap gap-2"><Button type="submit" icon={Scale}>Send the appeal</Button><Button variant="ghost" onClick={() => setWriting(false)}>Cancel</Button></div>
        </form>
      ) : (
        <div className="mt-5 flex flex-wrap items-center gap-3"><Button variant="secondary" icon={Scale} onClick={() => setWriting(true)}>Ask for a second look</Button><span className="text-small text-ink-3">You can do this once, within {APPEAL_DAYS} days.</span></div>
      ) : null}
    </Card>
  )
}
