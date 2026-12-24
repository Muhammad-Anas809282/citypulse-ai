import { CircleAlert, CircleCheck, Info, Sparkles, TriangleAlert, X, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { glide } from '@/lib/motion'
import { useToasts, type ToastItem, type ToastTone } from '@/store/toast'
import { IconButton } from './Button'

type AlertTone = 'info' | 'success' | 'warning' | 'critical' | 'ai'

const alertTones: Record<AlertTone, { icon: LucideIcon; className: string }> = {
  info: { icon: Info, className: 'bg-info-soft text-info-ink' },
  success: { icon: CircleCheck, className: 'bg-success-soft text-success-ink' },
  warning: { icon: TriangleAlert, className: 'bg-moderate-soft text-moderate-ink' },
  critical: { icon: CircleAlert, className: 'bg-critical-soft text-critical-ink' },
  ai: { icon: Sparkles, className: 'bg-ai-soft text-ai-ink' },
}

export function Alert({ tone = 'info', title, children, action }: { tone?: AlertTone; title: string; children?: ReactNode; action?: ReactNode }) {
  const { icon: Icon, className } = alertTones[tone]
  return (
    <div role={tone === 'critical' ? 'alert' : 'status'} className={cn('flex flex-wrap items-start gap-x-3 gap-y-2 rounded-md p-3.5', className)}>
      <Icon size={20} aria-hidden className="mt-0.5 shrink-0" />
      <div className="min-w-48 flex-1">
        <p className="font-semibold">{title}</p>
        {children && <div className="text-small text-ink-2">{children}</div>}
      </div>
      {action}
    </div>
  )
}

export function Progress({ value, label, tone = 'primary', showValue = true }: { value: number; label: string; tone?: 'primary' | 'ai' | 'success'; showValue?: boolean }) {
  const pct = Math.round(Math.min(100, Math.max(0, value)))
  return (
    <div>
      <div className="mb-1.5 flex justify-between gap-3 text-small">
        <span className="text-ink-2">{label}</span>
        {showValue && <span className="tabular font-semibold">{pct}%</span>}
      </div>
      <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-sunken">
        <div style={{ transform: `translateX(${pct - 100}%)` }} className={cn('size-full rounded-full transition-transform duration-500 ease-out', { primary: 'bg-primary', ai: 'bg-ai', success: 'bg-success' }[tone])} />
      </div>
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn('relative h-4 overflow-hidden rounded-sm bg-sunken', className)}>
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.4s_linear_infinite] bg-linear-to-r from-transparent via-hover to-transparent" />
    </div>
  )
}

/** Pass `heading="h1"` when this is the only content on the screen. */
export function EmptyState({ icon: Icon, title, children, action, heading: Heading = 'h3' }: { icon: LucideIcon; title: string; children: ReactNode; action?: ReactNode; heading?: 'h1' | 'h3' }) {
  return (
    <div className="grid justify-items-center px-4 py-8 text-center">
      <span className="mb-4 grid size-12 place-items-center rounded-lg bg-primary-soft text-primary-ink"><Icon size={24} aria-hidden /></span>
      <Heading className="text-h3">{title}</Heading>
      <p className="mt-1 max-w-sm text-body text-ink-2">{children}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

const toastIcon: Record<ToastTone, { icon: LucideIcon; className: string }> = {
  info: { icon: Info, className: 'text-info' },
  success: { icon: CircleCheck, className: 'text-success' },
  error: { icon: CircleAlert, className: 'text-critical' },
  ai: { icon: Sparkles, className: 'text-ai' },
}

function ToastCard({ item, paused }: { item: ToastItem; paused: boolean }) {
  const dismiss = useToasts((s) => s.dismiss)
  useEffect(() => {
    if (paused) return
    const timer = setTimeout(() => dismiss(item.id), item.action ? 7000 : 4500)
    return () => clearTimeout(timer)
  }, [paused, item, dismiss])
  const { icon: Icon, className } = toastIcon[item.tone]
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 24, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.12 } }}
      transition={glide}
      className="pointer-events-auto flex w-full items-start gap-3 rounded-lg border border-line bg-surface p-3.5 pr-2 shadow-float sm:w-88"
    >
      <Icon size={20} aria-hidden className={cn('mt-0.5 shrink-0', className)} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{item.title}</p>
        {item.body && <p className="text-small text-ink-2">{item.body}</p>}
        {item.action && (
          <button type="button" onClick={() => { item.action?.onClick(); dismiss(item.id) }} className="mt-1 min-h-8 rounded-sm text-small font-semibold text-primary underline underline-offset-3">
            {item.action.label}
          </button>
        )}
      </div>
      <IconButton icon={X} label="Dismiss" size="sm" className="-my-1" onClick={() => dismiss(item.id)} />
    </motion.li>
  )
}

/** Mount once near the root. Hovering or focusing the stack pauses every timer. */
export function Toaster() {
  const items = useToasts((s) => s.items)
  const [paused, setPaused] = useState(false)
  return (
    <ol
      aria-live="polite"
      aria-label="Messages"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--bar)+1rem)] z-70 grid gap-2 sm:left-auto sm:right-5"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {items.map((item) => <ToastCard key={item.id} item={item} paused={paused} />)}
      </AnimatePresence>
    </ol>
  )
}
