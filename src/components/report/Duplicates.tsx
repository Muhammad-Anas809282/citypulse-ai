import { ArrowRight, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { canConfirm, commentProblem, isOpen } from '@/domain/community'
import { formatDistance } from '@/domain/geo'
import type { DuplicateMatch } from '@/domain/reporting'
import type { Report } from '@/domain/types'
import { useCommunity, useEngagement } from '@/store/community'
import { useDraft } from '@/store/draft'
import { useViewerId } from '@/store/session'
import { toast } from '@/store/toast'
import { reportPath, TimeAgo } from '../community/parts'
import { useAccountGate } from '../community/useAccountGate'
import { MediaImage } from '../media/MediaImage'
import { AiTag, Button, Card, Checkbox, StatusBadge } from '../ui'
import { trackPath } from './paths'

/** Adds this person to an existing report instead of starting a second one. */
type Leave = (path: string, after: () => void) => void

function useJoin(onLeave: Leave) {
  const gate = useAccountGate()
  const viewerId = useViewerId()
  const engagement = useEngagement()
  const { toggle, addComment } = useCommunity()
  const { body, discard } = useDraft()
  return (report: Report, withWords: boolean) =>
    gate('add to this report', () => {
      if (canConfirm(report, viewerId) && !engagement.confirmed.includes(report.id)) toggle('confirm', report.id)
      if (!engagement.followed.includes(report.id)) toggle('follow', report.id)
      if (withWords) addComment(report.id, body)
      onLeave(report.authorId === viewerId ? trackPath(report.id) : reportPath(report.id), discard)
      toast.success('Added to the existing report', 'You confirmed it and will get every update.')
    })
}

function Match({ report, metres, onLeave }: { report: Report; metres: number; onLeave: Leave }) {
  const viewerId = useViewerId()
  const body = useDraft((s) => s.body)
  const canQuote = !commentProblem(body)
  const [withWords, setWithWords] = useState(canQuote)
  const join = useJoin(onLeave)
  const own = report.authorId === viewerId
  const counted = useEngagement().confirmed.includes(report.id)
  const cover = report.media[0]
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex items-start gap-4">
        {cover && <span className="w-24 shrink-0 overflow-hidden rounded-md aspect-8/5 sm:w-36"><MediaImage media={cover} /></span>}
        <div className="min-w-0 flex-1">
          <h3 className="text-h3"><Link to={reportPath(report.id)} className="rounded-sm hover:text-primary">{report.title}</Link></h3>
          <p className="tabular mt-0.5 text-small text-ink-3">{formatDistance(metres)} from your pin. <TimeAgo at={report.createdAt} /></p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1"><StatusBadge status={report.status} /><span className="tabular inline-flex items-center gap-1.5 text-small text-ink-2"><Users size={15} aria-hidden className="text-ink-3" />{report.confirmCount} confirmed{counted && ', including you'}</span></div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {canQuote ? <Checkbox label="Add my words as a comment" checked={withWords} onCheckedChange={setWithWords} /> : <span />}
        <Button size="sm" onClick={() => join(report, canQuote && withWords)}>{own ? 'Add to my earlier report' : 'Yes, it is the same'}</Button>
      </div>
    </li>
  )
}

/** Many voices on one report move faster than many reports with one voice each. */
export function Duplicates({ matches, onLeave }: { matches: DuplicateMatch[]; onLeave: Leave }) {
  const reports = useCommunity((s) => s.reports)
  const [hidden, setHidden] = useState(false)
  // Reports can close while the draft waits, so check again before offering one.
  const found = matches.flatMap((m) => { const report = reports.find((r) => r.id === m.reportId); return report && isOpen(report) ? [{ ...m, report }] : [] })
  const likely = found.filter((m) => m.likely)
  const others = found.filter((m) => !m.likely)
  if (!found.length || hidden) return null
  if (!likely.length) {
    return (
      <p className="text-small text-ink-2">
        <span className="font-semibold">Also open nearby, but a different problem: </span>
        {others.map((m, i) => <span key={m.reportId}>{i > 0 && ', '}<Link to={reportPath(m.reportId)} className="rounded-sm underline underline-offset-3 hover:text-primary">{m.report.title}</Link></span>)}.
      </p>
    )
  }
  return (
    <Card className="border-ai sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div><h2 className="text-h2">Is this the same problem?</h2><p className="mt-1 max-w-prose text-body text-ink-2">Someone may have reported it already. Adding your voice to theirs moves it up the list faster than a second report.</p></div>
        <AiTag />
      </div>
      <ul className="divide-y divide-line">{likely.map((m) => <Match key={m.reportId} report={m.report} metres={m.metres} onLeave={onLeave} />)}</ul>
      <div className="mt-4 border-t border-line pt-3"><Button variant="ghost" size="sm" trailingIcon={ArrowRight} onClick={() => setHidden(true)} className="-ml-3">No, mine is different</Button></div>
    </Card>
  )
}
