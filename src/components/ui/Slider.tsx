import { Slider as RSlider } from 'radix-ui'
import { cn } from '@/lib/cn'

interface SliderProps {
  label: string
  value: number
  onValueChange: (value: number) => void
  min?: number
  max: number
  step?: number
  /** Read aloud in place of the bare number, such as "24 hours". */
  text?: string
  /** A mark on the track, for the value that is in force now. */
  mark?: number
  disabled?: boolean
  className?: string
}

/** One number on a scale. Arrow keys move it by a step, Page Up and Page Down by ten. */
export function Slider({ label, value, onValueChange, min = 0, max, step = 1, text, mark, disabled, className }: SliderProps) {
  return (
    <RSlider.Root value={[value]} onValueChange={([v]) => v !== undefined && onValueChange(v)} min={min} max={max} step={step} disabled={disabled} className={cn('relative flex h-7 w-full pointer-coarse:h-11 touch-none items-center select-none data-disabled:opacity-50', className)}>
      <RSlider.Track className="relative h-1.5 grow rounded-full bg-sunken">
        <RSlider.Range className="absolute h-full rounded-full bg-primary" />
        {mark !== undefined && <span aria-hidden className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-ink-3" style={{ left: `${((mark - min) / (max - min)) * 100}%` }} />}
      </RSlider.Track>
      <RSlider.Thumb aria-label={label} aria-valuetext={text} className="hit relative block size-6 rounded-full border-2 border-primary bg-surface shadow-card transition-[scale] duration-150 ease-out hover:scale-110 active:scale-95" />
    </RSlider.Root>
  )
}
