import { Check, Minus, type LucideIcon } from 'lucide-react'
import { Checkbox as RCheckbox, RadioGroup as RRadio, Switch as RSwitch, ToggleGroup } from 'radix-ui'
import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

interface RowProps {
  id: string
  label: string
  detail?: string
  control: ReactNode
  reverse?: boolean
}

function Row({ id, label, detail, control, reverse }: RowProps) {
  return (
    <div className={cn('flex min-h-11 items-start gap-3 py-2', reverse && 'flex-row-reverse justify-between')}>
      {control}
      <label htmlFor={id} className="grid cursor-pointer text-body leading-6 text-ink">
        {label}
        {detail && <span className="text-small text-ink-3">{detail}</span>}
      </label>
    </div>
  )
}

interface ToggleProps {
  label: string
  detail?: string
  disabled?: boolean
}

const boxClass =
  'hit relative grid size-6 shrink-0 place-items-center border border-line-strong bg-surface text-on-primary transition-[background-color,border-color,scale] duration-150 ease-out ' +
  'hover:border-primary active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary'

export function Checkbox({ label, detail, checked, onCheckedChange, disabled }: ToggleProps & {
  checked: boolean | 'indeterminate'
  onCheckedChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <Row id={id} label={label} detail={detail} control={
      <RCheckbox.Root id={id} checked={checked} disabled={disabled} onCheckedChange={(c) => onCheckedChange(c === true)} className={cn(boxClass, 'rounded-sm data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary')}>
        <RCheckbox.Indicator>
          {checked === 'indeterminate' ? <Minus size={16} strokeWidth={3} aria-hidden /> : <Check size={16} strokeWidth={3} aria-hidden />}
        </RCheckbox.Indicator>
      </RCheckbox.Root>
    } />
  )
}

export function Switch({ label, detail, checked, onCheckedChange, disabled }: ToggleProps & {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <Row id={id} label={label} detail={detail} reverse control={
      <RSwitch.Root id={id} checked={checked} disabled={disabled} onCheckedChange={onCheckedChange} className="hit relative h-6 w-11 shrink-0 rounded-full bg-line-strong transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary">
        <RSwitch.Thumb className="block size-5 translate-x-0.5 rounded-full bg-surface shadow-card transition-transform duration-200 ease-out data-[state=checked]:translate-x-[22px]" />
      </RSwitch.Root>
    } />
  )
}

export function RadioGroup({ label, options, value, onValueChange }: {
  label: string
  options: { value: string; label: string; detail?: string }[]
  value: string
  onValueChange: (value: string) => void
}) {
  const id = useId()
  return (
    <RRadio.Root aria-label={label} value={value} onValueChange={onValueChange}>
      {options.map((o) => (
        <Row key={o.value} id={`${id}-${o.value}`} label={o.label} detail={o.detail} control={
          <RRadio.Item id={`${id}-${o.value}`} value={o.value} className={cn(boxClass, 'rounded-full')}>
            <RRadio.Indicator className="size-2.5 rounded-full bg-on-primary" />
          </RRadio.Item>
        } />
      ))}
    </RRadio.Root>
  )
}

interface ChipGroupProps<T extends string> {
  label: string
  options: { value: T; label: string; icon?: LucideIcon }[]
  value: T[]
  onValueChange: (value: T[]) => void
  /** Allow one choice only. */
  single?: boolean
}

/** Short options laid out in a wrapping row. Tap to choose, tap again to remove. */
export function ChipGroup<T extends string>({ label, options, value, onValueChange, single }: ChipGroupProps<T>) {
  const items = options.map(({ value: v, label: text, icon: Icon }) => {
    const Shown = value.includes(v) ? Check : Icon
    return (
      <ToggleGroup.Item key={v} value={v} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line-strong bg-surface px-3.5 text-body font-semibold text-ink-2 transition-[background-color,border-color,color,scale] duration-150 ease-out hover:border-primary hover:text-ink active:scale-[0.97] data-[state=on]:border-primary data-[state=on]:bg-primary-soft data-[state=on]:text-primary-ink">
        {Shown && <Shown size={17} strokeWidth={value.includes(v) ? 3 : 2} aria-hidden />}
        {text}
      </ToggleGroup.Item>
    )
  })
  const className = 'flex flex-wrap gap-2'
  return single ? (
    <ToggleGroup.Root type="single" aria-label={label} value={value[0] ?? ''} onValueChange={(v) => v && onValueChange([v as T])} className={className}>{items}</ToggleGroup.Root>
  ) : (
    <ToggleGroup.Root type="multiple" aria-label={label} value={value} onValueChange={(v) => onValueChange(v as T[])} className={className}>{items}</ToggleGroup.Root>
  )
}
