import { useState } from 'react'
import type { FlagReason } from '@/domain/types'
import { sendFlag } from '@/store/admin'
import { useViewerId } from '@/store/session'
import { toast } from '@/store/toast'
import { Button, ChipGroup, Field, Textarea } from '../ui'

const reasons: { value: FlagReason; label: string }[] = [
  { value: 'false', label: 'It is not true' },
  { value: 'insult', label: 'It insults someone' },
  { value: 'private', label: 'It shows private details' },
  { value: 'selling', label: 'It is an advert' },
  { value: 'other', label: 'Something else' },
]
const NOTE_MAX = 200

/** A file of its own: every report has a flag, and few are ever raised. */
export default function FlagForm({ kind, targetId, close }: { kind: 'report' | 'comment'; targetId: string; close: () => void }) {
  const viewerId = useViewerId()
  const [reason, setReason] = useState<FlagReason>('false')
  const [note, setNote] = useState('')
  const send = () => {
    if (!viewerId) return
    sendFlag({ kind, targetId, by: viewerId, reason, note: note.trim() || undefined })
    toast.success('Thank you', 'A moderator will read it. Nobody else is told that you asked.')
    close()
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); send() }} className="grid gap-5 pb-5">
      <ChipGroup single label="What is wrong?" options={reasons} value={[reason]} onValueChange={([r]) => r && setReason(r)} />
      <Field label="Anything the moderator should know" optional><Textarea rows={2} maxLength={NOTE_MAX} className="min-h-18" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={close}>Cancel</Button><Button type="submit">Send to a moderator</Button></div>
    </form>
  )
}
