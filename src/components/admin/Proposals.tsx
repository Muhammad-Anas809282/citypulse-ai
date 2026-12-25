import { CircleCheck, RefreshCw, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { adminOffice, type Proposal } from '@/data/live/admin'
import { useReading } from '@/lib/useReading'
import { usePlatform } from '@/store/platform'
import { toast } from '@/store/toast'
import { TimeAgo } from '../community/parts'
import { Button, Card, Skeleton } from '../ui'

/**
 * Changes that only take effect when a second administrator agrees. Live builds only: the demo has one
 * administrator at a time, so its changes take effect at once.
 */
export default function Proposals() {
  const { audit, reload } = usePlatform()
  // Every proposal and every answer is written to the log, so news in the log is news here.
  const { status, value, retry } = useReading(() => adminOffice.listProposals(), [audit])
  const [busy, setBusy] = useState<string | null>(null)
  const answer = async (p: Proposal, agrees: boolean) => {
    setBusy(p.id)
    try {
      await (agrees ? adminOffice.agree(p.id) : adminOffice.withdraw(p.id))
      toast.success(agrees ? 'It is in force' : p.mine ? 'You took it back' : 'You turned it down', p.target?.label)
    } catch (error) {
      toast.error('That did not go through', error instanceof Error ? error.message : 'Check your connection and try again.')
    }
    setBusy(null)
    await reload()
    retry()
  }
  if (!value?.length && status === 'ready') return null
  return (
    <Card padded={false} className="overflow-hidden">
      <div className="px-4 pt-5 pb-3 sm:px-5"><h2 className="text-h2">Waiting for a second administrator</h2><p className="text-small text-ink-3">These changes take effect when somebody else agrees.</p></div>
      {status === 'error' && <div className="flex flex-wrap items-center gap-3 px-4 pb-4 sm:px-5"><p className="text-body text-ink-2">The list did not load.</p><Button size="sm" variant="secondary" icon={RefreshCw} onClick={retry}>Try again</Button></div>}
      {status === 'reading' && !value && <div role="status" aria-label="Loading proposals" className="px-4 pb-5 sm:px-5"><Skeleton className="h-16 rounded-md" /></div>}
      <ul className="divide-y divide-line border-t border-line">
        {(value ?? []).map((p) => (
          <li key={p.id} className="flex flex-wrap items-start gap-4 px-4 py-4 sm:px-5">
            <span className="grid size-10 shrink-0 place-items-center rounded-md bg-sunken text-ink-2"><UsersRound size={19} aria-hidden /></span>
            <div className="min-w-48 flex-1">
              <h3 className="text-h3 leading-snug">{p.action}{p.target && <span className="font-normal text-ink-2">: {p.target.label}</span>}</h3>
              <p className="text-small text-ink-3">{p.mine ? 'You' : p.by} asked for this, <TimeAgo at={p.at} className="lowercase" /></p>
              {p.note && <p className="mt-1 text-body text-ink-2">{p.note}</p>}
              {p.changes && <ul className="mt-2 grid gap-1 text-small">{p.changes.map((c) => <li key={c.label}><span className="text-ink-2">{c.label}: </span><s className="text-ink-3">{c.before}</s> <span className="font-semibold">{c.after}</span></li>)}</ul>}
              {p.mine && <p className="mt-2 text-small text-ink-3">Somebody else has to agree.</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {!p.mine && !p.aboutMe && <Button size="sm" icon={CircleCheck} loading={busy === p.id} disabled={busy !== null} onClick={() => void answer(p, true)}>Agree</Button>}
              <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => void answer(p, false)}>{p.mine ? 'Take it back' : 'Turn it down'}</Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}
