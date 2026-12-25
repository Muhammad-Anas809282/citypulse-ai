import type { LucideIcon } from 'lucide-react'
import { RadioGroup } from 'radix-ui'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface TileOption<T extends string> {
  value: T
  label: string
  icon?: LucideIcon
  /** The figure that helps someone choose, such as "24 min". */
  figure?: ReactNode
  /** Said after the label by a screen reader, when the figure alone is not enough. */
  spoken?: string
  /** Marks the best choice. */
  best?: boolean
  /** Produced by a model, so its edge wears the AI colour. */
  forecast?: boolean
}

/** Pick one of a few options that each carry a figure. Arrow keys move between them. */
export function Tiles<T extends string>({ label, options, value, onValueChange, className }: { label: string; options: TileOption<T>[]; value: T; onValueChange: (value: T) => void; className?: string }) {
  return (
    <RadioGroup.Root aria-label={label} value={value} onValueChange={(v) => onValueChange(v as T)} orientation="horizontal" className={cn('grid auto-cols-fr grid-flow-col gap-1.5', className)}>
      {options.map(({ value: v, label: text, icon: Icon, figure, spoken, best, forecast }) => (
        <RadioGroup.Item
          key={v}
          value={v}
          aria-label={spoken ? `${text}, ${spoken}` : undefined}
          className={cn(
            'relative flex min-w-0 pointer-coarse:min-h-11 flex-col items-center justify-center gap-0.5 rounded-md border bg-surface px-0.5 py-2 text-center text-ink-2 transition-[border-color,background-color,color,scale] duration-150 ease-out',
            'hover:border-primary hover:text-ink active:scale-[0.97] data-[state=checked]:border-primary data-[state=checked]:bg-primary-soft data-[state=checked]:text-primary-ink',
            forecast ? 'border-dashed border-ai' : 'border-line-strong',
          )}
        >
          {Icon && <Icon size={20} aria-hidden />}
          <span className="max-w-full truncate text-caption font-semibold">{text}</span>
          {figure !== undefined && <span className="tabular flex min-h-4 items-center gap-0.5 text-caption leading-4 whitespace-nowrap">{figure}</span>}
          {best && <span aria-hidden className="absolute -top-1.5 -right-1 size-3 rounded-full border-2 border-surface bg-success" />}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}
