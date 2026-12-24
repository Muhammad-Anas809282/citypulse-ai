import { Lock, Megaphone } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState, type FormEvent } from 'react'
import { privateDetailIn } from '@/domain/community'
import { NOTE_MAX } from '@/domain/operations'
import { ease } from '@/lib/motion'
import { useOperations } from '@/store/operations'
import { toast } from '@/store/toast'
import { TimeAgo } from '../community/parts'
import { Avatar, Badge, Button, Card, CardHeader, Field, Switch, Textarea } from '../ui'
import type { Job } from './Desk'

/** Everything the department wrote about a job, newest first, and a place to add to it. */
export function WorkLog({ job }: { job: Job }) {
  const write = useOperations((s) => s.write)
  const [body, setBody] = useState('')
  const [shared, setShared] = useState(false)
  const [error, setError] = useState<string>()
  const lines = [...(job.order?.log ?? [])].sort((a, b) => b.at - a.at)
  const over = body.trim().length > NOTE_MAX
  const add = (e: FormEvent) => {
    e.preventDefault()
    const detail = shared ? privateDetailIn(body) : null
    if (!body.trim()) return setError('Write something first.')
    if (over) return setError(`Shorten this to ${NOTE_MAX} characters.`)
    if (detail) return setError(`Remove the ${detail}. This update is public.`)
    write(job.report.id, body, shared)
    if (shared) toast.success('Posted', 'It is on the public report, and everyone who follows it was told.')
    setBody('')
    setShared(false)
  }
  return (
    <Card className="sm:p-6">
      <CardHeader title="Work log" description="Private to your department, unless you share a line." />
      <form onSubmit={add} noValidate>
        <Field label="Add an update" error={error}>
          <Textarea rows={2} className="min-h-18" value={body} onChange={(e) => { setBody(e.target.value); setError(undefined) }} placeholder={shared ? 'Water is down by half. One lane is open again.' : 'Second pump requested from the Gulshan yard.'} />
        </Field>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <Switch label="Also tell the public" checked={shared} onCheckedChange={setShared} />
          <Button type="submit" size="sm" variant={shared ? 'primary' : 'secondary'} icon={shared ? Megaphone : Lock}>{shared ? 'Post update' : 'Add to log'}</Button>
        </div>
      </form>
      <ul aria-live="polite" className="mt-4 divide-y divide-line border-t border-line">
        <AnimatePresence initial={false}>
          {lines.map((line) => (
            <motion.li key={line.id} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: ease.out }} className="flex gap-3 py-3.5">
              <Avatar name={line.by} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-small"><span className="font-semibold text-ink">{line.by}</span><TimeAgo at={line.at} className="text-ink-3" />{line.shared && <Badge tone="primary" icon={Megaphone}>Public</Badge>}</p>
                <p className="mt-0.5 max-w-prose text-body wrap-anywhere text-ink-2">{line.body}</p>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
        {lines.length === 0 && <li className="py-4 text-body text-ink-3">Nothing written yet.</li>}
      </ul>
    </Card>
  )
}
