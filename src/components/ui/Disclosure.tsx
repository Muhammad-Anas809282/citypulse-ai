import { ChevronDown, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { Accordion as RAccordion, Tabs as RTabs, ToggleGroup } from 'radix-ui'
import { useId, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { glide } from '@/lib/motion'
import { useEdges } from '@/lib/useEdges'

export interface TabItem {
  value: string
  label: string
  count?: number
  content: ReactNode
}

interface TabsProps {
  items: TabItem[]
  label: string
  /** Leave out both to let the tabs keep their own state. */
  value?: string
  onValueChange?: (value: string) => void
  /** Reads the name of the tab as a heading. For tabs right under the page title, whose content starts with smaller headings. */
  headed?: boolean
}

export function Tabs({ items, label, value: controlled, onValueChange, headed }: TabsProps) {
  const id = useId()
  const [own, setOwn] = useState(items[0]?.value)
  const value = controlled ?? own
  const setValue = onValueChange ?? setOwn
  const row = useEdges<HTMLDivElement>(value)
  return (
    <RTabs.Root value={value} onValueChange={setValue}>
      <RTabs.List ref={row} aria-label={label} className="fade-edges relative flex gap-1 overflow-x-auto max-sm:gap-0 overflow-y-hidden border-b border-line [scrollbar-width:none]">
        {items.map((t) => (
          <RTabs.Trigger key={t.value} value={t.value} className="relative flex h-11 shrink-0 items-center gap-1.5 rounded-t-sm px-3 text-body max-sm:px-2.5 font-semibold text-ink-3 transition-colors duration-150 -outline-offset-2 hover:text-ink data-[state=active]:text-ink">
            {t.label}
            {t.count !== undefined && <span className="tabular rounded-sm bg-sunken px-1.5 text-caption text-ink-2">{t.count}</span>}
            {value === t.value && <motion.span layoutId={`${id}-line`} transition={glide} className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary" />}
          </RTabs.Trigger>
        ))}
      </RTabs.List>
      {items.map((t) => (
        <RTabs.Content key={t.value} value={t.value} className="pt-4">{headed && <h2 className="sr-only">{t.label}</h2>}{t.content}</RTabs.Content>
      ))}
    </RTabs.Root>
  )
}

interface SegmentedProps<T extends string> {
  label: string
  options: { value: T; label: string; icon?: LucideIcon }[]
  value: T
  onValueChange: (value: T) => void
  iconsOnly?: boolean
}

/** Pick exactly one of two to five short options. */
export function Segmented<T extends string>({ label, options, value, onValueChange, iconsOnly }: SegmentedProps<T>) {
  const id = useId()
  return (
    <ToggleGroup.Root type="single" aria-label={label} value={value} onValueChange={(v) => v && onValueChange(v as T)} className="inline-flex rounded-md bg-sunken p-1">
      {options.map(({ value: v, label: text, icon: Icon }) => (
        <ToggleGroup.Item key={v} value={v} aria-label={iconsOnly ? text : undefined} className={cn('relative isolate flex h-9 items-center pointer-coarse:h-11 gap-1.5 rounded-sm text-small font-semibold text-ink-2 transition-colors duration-150 hover:text-ink data-[state=on]:text-ink', iconsOnly ? 'w-9 justify-center pointer-coarse:w-11' : 'px-3 pointer-coarse:min-w-11 pointer-coarse:justify-center')}>
          {value === v && <motion.span layoutId={`${id}-thumb`} transition={glide} className="absolute inset-0 -z-10 rounded-sm border border-line bg-surface shadow-card" />}
          {Icon && <Icon size={17} aria-hidden />}
          {!iconsOnly && text}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}

export function Accordion({ items }: { items: { id: string; title: string; content: ReactNode }[] }) {
  return (
    <RAccordion.Root type="single" collapsible className="divide-y divide-line">
      {items.map((i) => (
        <RAccordion.Item key={i.id} value={i.id}>
          <RAccordion.Header className="text-body">
            <RAccordion.Trigger className="group flex min-h-12 w-full items-center justify-between gap-4 rounded-sm py-3 text-left font-sans font-semibold hover:text-primary">
              {i.title}
              <ChevronDown size={18} aria-hidden className="shrink-0 text-ink-3 transition-transform duration-200 ease-out group-data-[state=open]:rotate-180" />
            </RAccordion.Trigger>
          </RAccordion.Header>
          <RAccordion.Content className="layer-accordion overflow-hidden text-body text-ink-2"><div className="max-w-prose pb-4">{i.content}</div></RAccordion.Content>
        </RAccordion.Item>
      ))}
    </RAccordion.Root>
  )
}
