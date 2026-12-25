import { LoaderCircle, type LucideIcon } from 'lucide-react'
import { Slot } from 'radix-ui'
import type { ComponentProps, CSSProperties } from 'react'
import { cn } from '@/lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ai'
export type ButtonSize = 'sm' | 'md' | 'lg'

const base =
  'group/btn inline-flex shrink-0 select-none items-center justify-center rounded-md font-semibold whitespace-nowrap ' +
  'transition-[scale,color,border-color] duration-150 ease-out active:scale-[0.97] ' +
  'disabled:pointer-events-none disabled:opacity-50 aria-busy:pointer-events-none'

const variants: Record<ButtonVariant, { className: string; sweep: string }> = {
  primary: { className: 'bg-primary text-on-primary', sweep: 'var(--primary-hover)' },
  secondary: { className: 'border border-line-strong bg-surface text-ink hover:border-primary', sweep: 'var(--primary-soft)' },
  ghost: { className: 'text-ink-2 hover:text-ink', sweep: 'var(--hover)' },
  danger: { className: 'bg-critical text-on-critical', sweep: 'var(--critical-hover)' },
  ai: { className: 'bg-ai text-on-ai', sweep: 'var(--ai-hover)' },
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 gap-1.5 px-3 text-small pointer-coarse:h-11',
  md: 'h-11 gap-2 px-4 text-body',
  lg: 'h-13 gap-2.5 px-6 text-[1rem]',
}

const iconSize: Record<ButtonSize, number> = { sm: 16, md: 18, lg: 20 }

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: LucideIcon
  /** Sits after the label and nudges forward on hover. Use for "go somewhere" actions. */
  trailingIcon?: LucideIcon
  loading?: boolean
  /** Render the child element (usually a router Link) with button styling. */
  asChild?: boolean
}

export function Button({
  variant = 'primary', size = 'md', icon: Icon, trailingIcon: Trailing, loading = false, asChild, className, style, children, type, ...props
}: ButtonProps) {
  const Root = asChild ? Slot.Root : 'button'
  const v = variants[variant]
  const px = iconSize[size]
  return (
    <Root
      type={asChild ? undefined : (type ?? 'button')}
      aria-busy={loading || undefined}
      className={cn(base, 'sweep', v.className, sizes[size], className)}
      style={{ '--sweep': v.sweep, ...style } as CSSProperties}
      {...props}
    >
      {loading ? (
        <LoaderCircle size={px} aria-hidden className="animate-spin [animation-duration:600ms]" />
      ) : (
        Icon && <Icon size={px} aria-hidden className="shrink-0 transition-transform duration-200 ease-out group-hover/btn:scale-110" />
      )}
      <Slot.Slottable>{children}</Slot.Slottable>
      {Trailing && !loading && (
        <Trailing size={px} aria-hidden className="shrink-0 transition-transform duration-200 ease-out group-hover/btn:translate-x-0.5" />
      )}
    </Root>
  )
}

export interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  icon: LucideIcon
  /** Required: an icon alone has no accessible name. */
  label: string
  variant?: ButtonVariant
  size?: ButtonSize
}

const squares: Record<ButtonSize, string> = { sm: 'size-9 pointer-coarse:size-11', md: 'size-11', lg: 'size-13' }

export function IconButton({ icon: Icon, label, variant = 'ghost', size = 'md', className, style, type = 'button', ...props }: IconButtonProps) {
  const v = variants[variant]
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(base, 'sweep', v.className, squares[size], className)}
      style={{ '--sweep': v.sweep, ...style } as CSSProperties}
      {...props}
    >
      <Icon size={iconSize[size] + 1} aria-hidden className="shrink-0 transition-transform duration-200 ease-out group-hover/btn:scale-110" />
    </button>
  )
}
