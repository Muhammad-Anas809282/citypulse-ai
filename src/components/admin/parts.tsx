import type { LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Report } from '@/domain/types'
import { cn } from '@/lib/cn'
import { ease } from '@/lib/motion'
import { ReportFacts } from '../community/IncidentCard'
import { reportPath, TimeAgo, useIdentity } from '../community/parts'
import { UserText } from '../community/UserText'
import { MediaGallery } from '../media/MediaGallery'
import { Card } from '../ui'

/** Wide enough to read something beside its list. Narrower screens put it underneath. */
export const sideBySide = () => window.matchMedia('(min-width: 80rem)').matches

interface Entry {
  id: string
  icon: LucideIcon
  title: string
  body: ReactNode
  at: number
  /** Short facts under the text, such as badges. */
  facts?: ReactNode
}

/** A list of things to decide, with the chosen one open beside it. The next one opens by itself. */
export function DeciderList({ entries, openId, onOpen, label, children }: { entries: Entry[]; openId: string | undefined; onOpen: (id: string) => void; label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
      <ol aria-label={label} className="grid grid-cols-1 gap-2.5">
        <AnimatePresence initial={false} mode="popLayout">
          {entries.map(({ id, icon: Icon, title, body, at, facts }) => (
            <motion.li key={id} layout="position" exit={{ opacity: 0, x: -24, transition: { duration: 0.16 } }} transition={{ duration: 0.28, ease: ease.out }}>
              <button
                type="button"
                aria-pressed={id === openId}
                onClick={() => { onOpen(id); if (!sideBySide()) requestAnimationFrame(() => document.getElementById('decide')?.scrollIntoView({ block: 'start', behavior: 'smooth' })) }}
                className={cn('flex w-full items-start gap-3.5 rounded-lg border border-line bg-surface p-3.5 text-left transition-[border-color,box-shadow,scale] duration-150 ease-out hover:border-primary active:scale-[0.99]', id === openId && 'border-primary ring-1 ring-primary')}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-sunken text-ink-2"><Icon size={18} aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="text-h3 leading-snug font-semibold">{title}</span><TimeAgo at={at} className="text-small text-ink-3" /></span>
                  <span className="mt-0.5 line-clamp-2 block text-small text-ink-2">{body}</span>
                  {facts && <span className="mt-2 flex flex-wrap items-center gap-2">{facts}</span>}
                </span>
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
      <div id="decide" className="scroll-mt-20 xl:sticky xl:top-22">
        <motion.div key={openId} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, ease: ease.out }}>{children}</motion.div>
      </div>
    </div>
  )
}

/** A report as it was sent, for someone who has to judge it. */
export function ReportEvidence({ report, className }: { report: Report; className?: string }) {
  const { name } = useIdentity(report.authorId)
  return (
    <div className={className}>
      <h3 className="text-h3"><Link to={reportPath(report.id)} className="rounded-sm hover:text-primary">{report.title}</Link></h3>
      <p className="mt-0.5 mb-2 text-small text-ink-3"><span className="tabular">{report.id}</span>, from {name}. {report.place}, {report.area}. <TimeAgo at={report.createdAt} /></p>
      <ReportFacts report={report} />
      <UserText className="mt-3 max-w-prose text-body">{report.body}</UserText>
      <MediaGallery media={report.media} title={report.title} className="mt-3 max-w-lg" />
    </div>
  )
}

/** A label and a figure that opens the screen behind it. */
export function FigureLink({ to, label, value, note, alarm }: { to: string; label: string; value: ReactNode; note: ReactNode; alarm?: boolean }) {
  return (
    <Card interactive className="relative">
      <Link to={to} className="text-small text-ink-2 outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus">{label}</Link>
      <div className={cn('display-face tabular mt-1 text-[2.25rem] leading-tight tracking-[-0.03em]', alarm && 'text-critical-ink')}>{value}</div>
      <p className="mt-0.5 text-small text-ink-3">{note}</p>
    </Card>
  )
}
