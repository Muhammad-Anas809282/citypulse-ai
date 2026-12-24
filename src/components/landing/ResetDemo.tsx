import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { resetDemo } from '@/app/demo'
import { isLive } from '@/lib/mode'
import { freshRun, useGuide } from '@/store/guide'
import { toast } from '@/store/toast'
import { Button, Dialog } from '../ui'

/** Puts the demo back to its original data, after asking. On the public pages, where nobody is in the middle of something. */
export function ResetDemo() {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    await resetDemo({ stay: true })
    // A story that was stopped half way has lost its report.
    useGuide.setState(freshRun)
    setBusy(false)
    setOpen(false)
    toast.success('Demo data is back to the start', 'Everything added in this browser is gone.')
  }
  if (isLive) return null
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={<Button variant="secondary" icon={RotateCcw} className="justify-self-start">Reset demo</Button>}
      title="Reset the demo?"
      description="Every report, comment, account and decision made in this browser is removed. This cannot be undone."
      footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Keep everything</Button><Button variant="danger" loading={busy} onClick={run}>Reset demo</Button></>}
    />
  )
}
