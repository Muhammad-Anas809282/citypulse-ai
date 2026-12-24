import { X } from 'lucide-react'
import { Dialog as Radix, DropdownMenu, Popover as RPopover, Tooltip as RTooltip } from 'radix-ui'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { usePullDown } from '@/lib/usePullDown'
import { useReturnFocus } from '@/lib/useReturnFocus'
import { IconButton } from './Button'

interface ModalProps {
  title: string
  description?: string
  trigger?: ReactNode
  footer?: ReactNode
  children?: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

function ModalFrame({ title, description, footer, children }: Omit<ModalProps, 'trigger' | 'open' | 'onOpenChange'>) {
  const { closer, ...pull } = usePullDown()
  return (
    <>
      <header {...pull} className="relative flex items-start justify-between gap-4 p-5 pb-3 max-sm:touch-none max-sm:pt-7">
        <span aria-hidden className="absolute top-2.5 left-1/2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-line-strong/60 sm:hidden" />
        <div className="min-w-0">
          <Radix.Title className="text-h2">{title}</Radix.Title>
          {description && <Radix.Description className="mt-1 text-body text-ink-2">{description}</Radix.Description>}
        </div>
        <Radix.Close ref={closer} asChild><IconButton icon={X} label="Close" size="sm" className="-mt-1 -mr-1.5" /></Radix.Close>
      </header>
      {children && <div className="min-h-0 flex-1 overflow-y-auto px-5 py-2">{children}</div>}
      {footer && <footer className="flex flex-wrap justify-end gap-2 p-5 pt-4 max-sm:*:grow">{footer}</footer>}
    </>
  )
}

/** The same dialog or panel on a phone: full width, from the bottom edge, never quite the whole screen. */
const risen = 'layer-sheet max-sm:max-h-[calc(92dvh-var(--guide))] max-sm:max-w-none max-sm:rounded-t-xl max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]'
/** The guided demo lies beside every dialog. Pressing its buttons is not pressing outside. */
const beside = (e: { target: EventTarget | null; detail: { originalEvent: Event }; preventDefault: () => void }) => {
  const { target } = e.detail.originalEvent
  if (target instanceof Element && target.closest('[data-guide]')) e.preventDefault()
}
const overlay = 'layer-overlay fixed inset-0 z-40 bg-scrim/55'

export function Dialog({ trigger, open, onOpenChange, ...frame }: ModalProps) {
  const focus = useReturnFocus()
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Radix.Trigger asChild>{trigger}</Radix.Trigger>}
      <Radix.Portal>
        <Radix.Overlay className={cn(overlay, 'grid place-items-center overflow-y-auto p-4 pb-[calc(1rem+var(--guide))] max-sm:place-items-end max-sm:overflow-hidden max-sm:p-0 max-sm:pb-(--guide)')}>
          <Radix.Content {...focus} onInteractOutside={beside} aria-describedby={frame.description ? undefined : ''} className={cn('layer-dialog flex max-h-[calc(100dvh-2rem-var(--guide))] w-full max-w-lg flex-col rounded-xl bg-surface shadow-float outline-none', risen)}>
            <ModalFrame {...frame} />
          </Radix.Content>
        </Radix.Overlay>
      </Radix.Portal>
    </Radix.Root>
  )
}

export function DialogClose({ children }: { children: ReactNode }) {
  return <Radix.Close asChild>{children}</Radix.Close>
}

const sides = {
  right: `layer-right top-0 bottom-(--guide) right-0 w-full max-w-md max-sm:top-auto max-sm:left-0 sm:rounded-l-xl ${risen}`,
  bottom: 'layer-bottom inset-x-0 bottom-(--guide) max-h-[calc(88dvh-var(--guide))] rounded-t-xl pb-[env(safe-area-inset-bottom)]',
}

/** A side panel, or a sheet from the bottom on phones. */
export function Drawer({ trigger, open, onOpenChange, side = 'right', ...frame }: ModalProps & { side?: keyof typeof sides }) {
  const focus = useReturnFocus()
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Radix.Trigger asChild>{trigger}</Radix.Trigger>}
      <Radix.Portal>
        <Radix.Overlay className={overlay} />
        <Radix.Content {...focus} onInteractOutside={beside} aria-describedby={frame.description ? undefined : ''} className={cn('fixed z-50 flex flex-col bg-surface shadow-float outline-none', sides[side])}>
          <ModalFrame {...frame} />
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  )
}

const floating = 'layer-pop z-50 rounded-md border border-line bg-surface text-ink shadow-float'

interface PopoverProps {
  trigger: ReactNode
  label: string
  children: ReactNode
  align?: 'start' | 'center' | 'end'
  open?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
}

export function Popover({ trigger, label, children, align = 'start', open, onOpenChange, className }: PopoverProps) {
  return (
    <RPopover.Root open={open} onOpenChange={onOpenChange}>
      <RPopover.Trigger asChild>{trigger}</RPopover.Trigger>
      <RPopover.Portal>
        <RPopover.Content aria-label={label} align={align} sideOffset={8} collisionPadding={12} className={cn(floating, 'w-72 p-4 outline-none', className)}>{children}</RPopover.Content>
      </RPopover.Portal>
    </RPopover.Root>
  )
}

export interface MenuEntry {
  label: string
  icon?: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean; className?: string }>
  onSelect: () => void
  danger?: boolean
}

export function Menu({ trigger, entries, align = 'end' }: { trigger: ReactNode; entries: MenuEntry[]; align?: 'start' | 'end' }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align={align} sideOffset={6} collisionPadding={12} className={cn(floating, 'min-w-52 p-1')}>
          {entries.map(({ label, icon: Icon, onSelect, danger }) => (
            <DropdownMenu.Item key={label} onSelect={onSelect} className={cn('flex h-10 cursor-pointer pointer-coarse:h-11 items-center gap-2.5 rounded-sm px-2.5 text-body outline-none data-[highlighted]:bg-hover', danger && 'text-critical-ink')}>
              {Icon && <Icon size={17} aria-hidden className={danger ? undefined : 'text-ink-3'} />}
              {label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

export const TooltipProvider = ({ children }: { children: ReactNode }) => (
  <RTooltip.Provider delayDuration={350} skipDelayDuration={400}>{children}</RTooltip.Provider>
)

export function Tooltip({ content, children, side = 'top', disabled }: { content: ReactNode; children: ReactNode; side?: 'top' | 'right' | 'bottom' | 'left'; disabled?: boolean }) {
  if (disabled) return children
  return (
    <RTooltip.Root>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content side={side} sideOffset={7} collisionPadding={8} className="layer-pop z-60 max-w-64 rounded-sm bg-ink px-2.5 py-1.5 text-small text-canvas">{content}</RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  )
}
