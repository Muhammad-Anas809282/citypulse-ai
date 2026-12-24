import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/cn'

interface CardProps extends ComponentProps<'div'> {
  /** Adds hover lift. Use only when the whole card is a link or button. */
  interactive?: boolean
  padded?: boolean
}

export function Card({ interactive, padded = true, className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-lg border border-line bg-surface',
        padded && 'p-5',
        interactive && 'transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-primary hover:shadow-float active:translate-y-0 active:scale-[0.99]',
        className,
      )}
      {...props}
    />
  )
}

/** `level` is for the outline that screen readers use, not for the look. Use 2 when no other heading comes between the card and the page title. */
export function CardHeader({ title, description, action, level = 3, className }: { title: string; description?: string; action?: ReactNode; level?: 2 | 3; className?: string }) {
  const Heading = `h${level}` as const
  return (
    <div className={cn('mb-4 flex items-start justify-between gap-4', className)}>
      <div>
        <Heading className="text-h3">{title}</Heading>
        {description && <p className="mt-0.5 text-small text-ink-3">{description}</p>}
      </div>
      {action}
    </div>
  )
}

export function StatCard({ label, value, change, better, note }: { label: string; value: string; change?: string; better?: boolean; note?: string }) {
  return (
    <Card>
      <p className="text-small text-ink-2">{label}</p>
      <p className="display-face tabular mt-1 text-[2rem] leading-tight tracking-[-0.03em]">{value}</p>
      <p className="mt-1 text-small text-ink-3">
        {change && <span className={cn('font-semibold', better ? 'text-success-ink' : 'text-critical-ink')}>{change} </span>}
        {note}
      </p>
    </Card>
  )
}
