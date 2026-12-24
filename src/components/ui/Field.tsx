import { CircleAlert, Search, X, type LucideIcon } from 'lucide-react'
import { createContext, use, useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

interface FieldContextValue {
  id: string
  describedBy?: string
  invalid: boolean
}

const FieldContext = createContext<FieldContextValue | null>(null)

/** Props that tie a control to the label, hint and error of the Field around it. */
export function useFieldProps() {
  const field = use(FieldContext)
  if (!field) return {}
  return { id: field.id, 'aria-describedby': field.describedBy, 'aria-invalid': field.invalid || undefined }
}

interface FieldProps {
  label: string
  hint?: string
  error?: string
  optional?: boolean
  children: ReactNode
  className?: string
}

export function Field({ label, hint, error, optional, children, className }: FieldProps) {
  const id = useId()
  const messageId = `${id}-message`
  const message = error ?? hint
  return (
    <FieldContext value={{ id, describedBy: message ? messageId : undefined, invalid: Boolean(error) }}>
      <div className={cn('grid content-start gap-1.5', className)}>
        <label htmlFor={id} className="flex items-baseline justify-between gap-2 text-small font-semibold text-ink">
          {label}
          {optional && <span className="font-normal text-ink-3">Optional</span>}
        </label>
        {children}
        {message && (
          <p id={messageId} role={error ? 'alert' : undefined} className={cn('flex items-start gap-1.5 text-small', error ? 'text-critical-ink' : 'text-ink-3')}>
            {error && <CircleAlert size={15} aria-hidden className="mt-0.5 shrink-0" />}
            {message}
          </p>
        )}
      </div>
    </FieldContext>
  )
}

export const controlClass =
  'w-full rounded-md border border-line-strong bg-surface text-[1rem] text-ink sm:text-body pointer-coarse:text-[1rem] ' +
  'placeholder:text-ink-3 transition-[border-color,box-shadow] duration-150 ' +
  'hover:border-ink-2 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/25 ' +
  'aria-invalid:border-critical aria-invalid:focus-visible:ring-critical/25 ' +
  'disabled:cursor-not-allowed disabled:border-line disabled:bg-sunken disabled:text-ink-3'

interface InputProps extends ComponentProps<'input'> {
  icon?: LucideIcon
}

export function Input({ icon: Icon, className, ...props }: InputProps) {
  const field = useFieldProps()
  return (
    <div className="relative">
      {Icon && <Icon size={18} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />}
      <input {...field} className={cn(controlClass, 'h-11 px-3', Icon && 'pl-10', className)} {...props} />
    </div>
  )
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea {...useFieldProps()} rows={4} className={cn(controlClass, 'min-h-24 resize-y px-3 py-2.5 leading-normal', className)} {...props} />
}

interface SearchInputProps {
  value: string
  onValueChange: (value: string) => void
  label: string
  placeholder?: string
  className?: string
}

export function SearchInput({ value, onValueChange, label, placeholder, className }: SearchInputProps) {
  return (
    <div className={cn('relative', className)}>
      <Search size={18} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
      <input
        type="text"
        role="searchbox"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onValueChange('')}
        className={cn(controlClass, 'h-11 px-10')}
      />
      {value && (
        <button type="button" aria-label="Clear search" onClick={() => onValueChange('')} className="hit absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-ink">
          <X size={16} aria-hidden />
        </button>
      )}
    </div>
  )
}
