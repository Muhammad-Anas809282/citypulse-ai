import { Building2, CornerDownRight, Flag, ThumbsUp, Trash2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { COMMENT_LIMIT, commentCount, commentProblem, threadComments, type CommentNode } from '@/domain/community'
import type { Comment, Report } from '@/domain/types'
import { cn } from '@/lib/cn'
import { ease } from '@/lib/motion'
import { useCommunity, useEngagement, useViewer } from '@/store/community'
import { useDepartment } from '@/store/directory'
import { useViewerId } from '@/store/session'
import { toast } from '@/store/toast'
import { Badge, Button, DemoTag, Field, Textarea } from '../ui'
import { FlagDialog } from './FlagDialog'
import { Count, PersonAvatar, PersonName, TimeAgo, useIdentity } from './parts'
import { useAccountGate } from './useAccountGate'
import { UserText } from './UserText'

function Composer({ reportId, parentId, onDone, label, autoFocus }: { reportId: string; parentId?: string; onDone?: () => void; label: string; autoFocus?: boolean }) {
  const gate = useAccountGate()
  const viewer = useViewer()
  const addComment = useCommunity((s) => s.addComment)
  const [body, setBody] = useState('')
  const [error, setError] = useState<string>()
  const ref = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (autoFocus) ref.current?.querySelector('textarea')?.focus()
  }, [autoFocus])

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    gate('join the conversation', () => {
      const problem = commentProblem(body)
      if (problem) {
        setError(problem)
        ref.current?.querySelector('textarea')?.focus()
        return
      }
      addComment(reportId, body, parentId)
      setBody('')
      setError(undefined)
      onDone?.()
    })
  }

  const left = COMMENT_LIMIT - body.trim().length
  return (
    <form ref={ref} onSubmit={submit} noValidate className="flex gap-3">
      {viewer && <PersonAvatar id={viewer.id} size={parentId ? 'sm' : 'md'} className="mt-7" />}
      <div className="min-w-0 flex-1">
        <Field label={label} error={error}>
          <Textarea
            rows={2}
            value={body}
            placeholder={parentId ? undefined : 'What have you seen? Is there a safe way around?'}
            onChange={(e) => { setBody(e.target.value); setError(undefined) }}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit() }}
            className="min-h-18"
          />
        </Field>
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className={cn('text-small text-ink-3', left < 0 && 'font-semibold text-critical-ink')}>
            {left < 80 ? <span className="tabular">{left < 0 ? `${-left} characters too long` : `${left} characters left`}</span> : 'Public. Leave out phone numbers and addresses.'}
          </p>
          <div className="flex gap-2">
            {onDone && <Button variant="ghost" size="sm" onClick={onDone}>Cancel</Button>}
            <Button type="submit" size="sm">{parentId ? 'Reply' : 'Comment'}</Button>
          </div>
        </div>
      </div>
    </form>
  )
}

function CommentItem({ comment, onReply, compact }: { comment: Comment; onReply?: () => void; compact?: boolean }) {
  const gate = useAccountGate()
  const viewerId = useViewerId()
  const helpful = useEngagement().helpful.includes(comment.id)
  const { toggle, setCommentDeleted } = useCommunity()
  const department = useDepartment(comment.official ? comment.authorId : '')
  const own = !comment.official && comment.authorId === viewerId
  const [flagging, setFlagging] = useState(false)

  if (comment.removed) return <p className="py-1 text-body text-ink-3">A moderator removed this comment.</p>
  if (comment.deleted) return <p className="py-1 text-body text-ink-3">This comment was deleted by its author.</p>

  const remove = () => {
    setCommentDeleted(comment.id, true)
    toast.info('Comment deleted', undefined, { label: 'Undo', onClick: () => setCommentDeleted(comment.id, false) })
  }
  return (
    <article className="flex gap-3">
      {comment.official ? (
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary text-on-primary"><Building2 size={18} aria-hidden /></span>
      ) : (
        <PersonAvatar id={comment.authorId} size={compact ? 'sm' : 'md'} />
      )}
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-6">
          {comment.official ? <span className="font-semibold">{department?.name}</span> : <PersonName id={comment.authorId} />}
          {comment.official && <Badge tone="primary">Official update</Badge>}
          <TimeAgo at={comment.createdAt} className="text-small text-ink-3" />
        </p>
        <UserText className="mt-0.5 max-w-prose text-body wrap-anywhere whitespace-pre-line">{comment.body}</UserText>
        <div className="mt-1 -ml-2.5 flex flex-wrap gap-0.5">
          <Button variant="ghost" size="sm" icon={ThumbsUp} aria-pressed={helpful} disabled={own} onClick={() => gate('mark this as helpful', () => toggle('helpful', comment.id))} className={cn('px-2.5', helpful && 'text-primary [&_svg]:fill-current')}>
            Helpful {comment.helpfulCount > 0 && <Count value={comment.helpfulCount} />}
          </Button>
          {onReply && <Button variant="ghost" size="sm" icon={CornerDownRight} onClick={onReply} className="px-2.5">Reply</Button>}
          {own && <Button variant="ghost" size="sm" icon={Trash2} onClick={remove} className="px-2.5">Delete</Button>}
          {!own && !comment.official && <Button variant="ghost" size="sm" icon={Flag} onClick={() => gate('ask a moderator to look', () => setFlagging(true))} className="px-2.5">Flag</Button>}
        </div>
        <FlagDialog open={flagging} onOpenChange={setFlagging} kind="comment" targetId={comment.id} />
      </div>
    </article>
  )
}

function Thread({ node, reportId }: { node: CommentNode; reportId: string }) {
  const gate = useAccountGate()
  const [replying, setReplying] = useState(false)
  const { name } = useIdentity(node.authorId)
  const department = useDepartment(node.official ? node.authorId : '')
  const enter = { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, transition: { duration: 0.12 } }, transition: { duration: 0.28, ease: ease.out } } as const
  return (
    <motion.li {...enter} className={cn('py-4', node.official && '-mx-3 my-2 rounded-md bg-primary-soft px-3')}>
      <CommentItem comment={node} onReply={node.deleted || node.removed ? undefined : () => gate('reply', () => setReplying(true))} />
      {(node.replies.length > 0 || replying) && (
        <ul className="mt-3 ml-4.5 grid gap-4 border-l border-line pl-5 sm:ml-12 sm:pl-0 sm:border-0">
          <AnimatePresence initial={false}>
            {node.replies.map((r) => <motion.li key={r.id} {...enter}><CommentItem comment={r} compact /></motion.li>)}
          </AnimatePresence>
          {replying && <li><Composer autoFocus reportId={reportId} parentId={node.id} label={`Reply to ${node.official ? department?.shortName : name}`} onDone={() => setReplying(false)} /></li>}
        </ul>
      )}
    </motion.li>
  )
}

export function Comments({ report }: { report: Report }) {
  const all = useCommunity((s) => s.comments)
  const threads = threadComments(all, report.id)
  const count = commentCount(all, report.id)
  return (
    <section id="comments" aria-labelledby="comments-title" className="scroll-mt-14">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id="comments-title" className="text-h2">{count === 0 ? 'No comments yet' : `${count} ${count === 1 ? 'comment' : 'comments'}`}</h2>
        <DemoTag>Replies are simulated</DemoTag>
      </div>
      <Composer reportId={report.id} label="Add what you know" />
      <ul aria-live="polite" className="mt-4 divide-y divide-line">
        <AnimatePresence initial={false}>{threads.map((node) => <Thread key={node.id} node={node} reportId={report.id} />)}</AnimatePresence>
      </ul>
    </section>
  )
}
