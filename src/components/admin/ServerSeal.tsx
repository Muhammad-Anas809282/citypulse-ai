import { BadgeCheck, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { adminOffice } from '@/data/live/admin'
import { Alert, Button, Card, CardHeader } from '../ui'

type Checked = Awaited<ReturnType<typeof adminOffice.checkAudit>>

/** Live builds only. The server holds the key of the seals, so only the server can check them. */
export default function ServerSeal() {
  const [result, setResult] = useState<Checked | 'failed' | null>(null)
  const [busy, setBusy] = useState(false)
  const check = async () => {
    setBusy(true)
    setResult(await adminOffice.checkAudit().catch(() => 'failed' as const))
    setBusy(false)
  }
  return (
    <Card>
      <CardHeader title="Can this log be trusted?" description="The server seals every decision to the one before it, so a change anywhere breaks the chain." className="mb-3" />
      {result && (
        <div className="mb-3">
          {result === 'failed' ? <Alert tone="warning" title="The check did not finish">Check your connection, then try again.</Alert>
            : result.whole ? <Alert tone="success" title={`All ${result.count} entries are as they were written`}>Checked just now, by the server.</Alert>
              : <Alert tone="critical" title="The log was changed">The chain breaks at entry {result.brokenAt}{result.entry ? `, “${result.entry.action}”` : ''}.</Alert>}
        </div>
      )}
      <Button size="sm" variant="secondary" loading={busy} icon={typeof result === 'object' && result?.whole ? ShieldCheck : BadgeCheck} onClick={() => void check()}>Check the log</Button>
    </Card>
  )
}
