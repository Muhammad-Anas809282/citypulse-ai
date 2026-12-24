import { Check, ChevronDown } from 'lucide-react'
import { Select as Radix } from 'radix-ui'
import { cn } from '@/lib/cn'
import { controlClass, useFieldProps } from './Field'

export interface SelectOption {
  value: string
  label: string
  detail?: string
}

interface SelectProps {
  options: SelectOption[]
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  placeholder?: string
  disabled?: boolean
  /** Needed only when the select is not inside a Field. */
  label?: string
  className?: string
}

export function Select({ options, placeholder = 'Choose one', label, className, ...root }: SelectProps) {
  return (
    <Radix.Root {...root}>
      <Radix.Trigger {...useFieldProps()} aria-label={label} className={cn(controlClass, 'flex h-11 items-center justify-between gap-2 px-3 text-left data-[placeholder]:text-ink-3', className)}>
        <span className="truncate"><Radix.Value placeholder={placeholder} /></span>
        <Radix.Icon asChild><ChevronDown size={18} aria-hidden className="shrink-0 text-ink-3" /></Radix.Icon>
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Content position="popper" sideOffset={6} className="layer-pop z-50 max-h-(--radix-select-content-available-height) w-(--radix-select-trigger-width) overflow-hidden rounded-md border border-line bg-surface shadow-float">
          <Radix.Viewport className="p-1">
            {options.map((o) => (
              <Radix.Item key={o.value} value={o.value} className="relative flex cursor-pointer items-center rounded-sm py-2 pointer-coarse:min-h-11 pr-9 pl-2.5 text-body text-ink outline-none select-none data-[highlighted]:bg-hover">
                <span className="grid">
                  <Radix.ItemText>{o.label}</Radix.ItemText>
                  {o.detail && <span className="text-small text-ink-3">{o.detail}</span>}
                </span>
                <Radix.ItemIndicator className="absolute right-2.5"><Check size={17} aria-hidden className="text-primary" /></Radix.ItemIndicator>
              </Radix.Item>
            ))}
          </Radix.Viewport>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  )
}
