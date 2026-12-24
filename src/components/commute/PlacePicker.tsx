import { LocateFixed, MapPin, X, type LucideIcon } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { placeAt } from '@/data/destinations'
import { findPlaces, type Place } from '@/domain/commute'
import { cn } from '@/lib/cn'
import { useMyLocation, type LocationProblem } from '@/lib/useMyLocation'
import { controlClass } from '../ui/Field'
import { iconOfPlace } from './words'

const problems: Record<LocationProblem, string> = {
  denied: 'Location is switched off for this site. Allow it in your browser, or choose a place.',
  missing: 'Your device could not find where you are. Choose a place instead.',
  slow: 'Finding you took too long. Try again, or choose a place.',
  outside: 'You seem to be outside Karachi. Choose a place in the city.',
}

interface Option {
  id: string
  label: string
  detail?: string
  icon: LucideIcon
  group?: string
  run: () => void
}

interface PlacePickerProps {
  label: string
  placeholder: string
  value: Place | null
  onPick: (place: Place | null) => void
  /** Places offered before anyone types, under a heading each. */
  offers: { title: string; places: Place[] }[]
  /** Everything that can be searched. */
  places: Place[]
  onPickOnMap: () => void
}

/** Type a place, or take one that is offered. Follows the combobox pattern, so arrows, Enter and Escape work. */
export function PlacePicker({ label, placeholder, value, onPick, offers, places, onPickOnMap }: PlacePickerProps) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  /** Null while the box shows the chosen place instead of what someone types. */
  const [typed, setTyped] = useState<string | null>(null)
  const [active, setActive] = useState(-1)
  const [problem, setProblem] = useState<string>()

  const take = (place: Place) => {
    onPick(place)
    setTyped(null)
    setOpen(false)
    setProblem(undefined)
  }
  const { find, finding } = useMyLocation({ onFound: (at) => take({ ...placeAt(at), id: 'me', name: 'My location', kind: 'me' }), onProblem: (p) => { setProblem(problems[p]); setOpen(true) } })

  const query = typed?.trim() ?? ''
  const matches = useMemo(() => findPlaces(query, places), [query, places])
  const toOption = (group?: string) => (p: Place): Option => ({ id: `${group ?? 'match'}-${p.id}`, label: p.name, detail: p.area, icon: iconOfPlace(p), group, run: () => take(p) })
  const options: Option[] = query
    ? matches.map(toOption())
    : [
        { id: 'me', label: finding ? 'Finding you…' : 'Use my location', icon: LocateFixed, run: find },
        { id: 'map', label: 'Choose on the map', icon: MapPin, run: () => { setOpen(false); setTyped(null); onPickOnMap() } },
        ...offers.flatMap((o) => o.places.map(toOption(o.title))),
      ]
  const show = () => {
    setOpen(true)
    setActive(-1)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return show()
      const next = (active + (e.key === 'ArrowDown' ? 1 : active < 0 ? 0 : -1) + options.length) % options.length
      setActive(next)
      document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' })
    } else if (e.key === 'Enter' && open) {
      e.preventDefault()
      // Typing a name and pressing Enter takes the best match.
      options[active < 0 && query ? 0 : active]?.run()
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      setTyped(null)
    } else if (e.key === 'Tab') setOpen(false)
  }

  return (
    <Popover.Root open={open}>
      <Popover.Anchor asChild>
        <div ref={box} className="relative">
          <input
            ref={input}
            role="combobox"
            aria-label={label}
            aria-expanded={open}
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
            aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
            autoComplete="off"
            spellCheck={false}
            placeholder={placeholder}
            value={typed ?? value?.name ?? ''}
            onChange={(e) => { setTyped(e.target.value); setOpen(true); setActive(-1); setProblem(undefined) }}
            onFocus={(e) => e.target.select()}
            onClick={show}
            onKeyDown={onKeyDown}
            onBlur={(e) => { if (!document.getElementById(`${id}-list`)?.contains(e.relatedTarget)) setTyped(null) }}
            className={cn(controlClass, 'h-11 truncate pr-10 pl-3')}
          />
          {(value || typed) && (
            <button type="button" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => { onPick(null); setTyped(null); input.current?.focus(); show() }} className="hit absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-ink">
              <X size={16} aria-hidden />
            </button>
          )}
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }}
          className="layer-pop z-50 flex max-h-(--radix-popover-content-available-height) w-(--radix-popover-trigger-width) flex-col overflow-hidden rounded-md border border-line bg-surface text-ink shadow-float outline-none"
        >
          {problem && <p role="alert" className="border-b border-line px-3 py-2 text-small text-critical-ink">{problem}</p>}
          <ul id={`${id}-list`} role="listbox" aria-label={label} tabIndex={-1} className="max-h-80 overflow-y-auto overscroll-contain p-1">
            {options.map((o, i) => (
              <li key={o.id} role="presentation">
                {o.group && o.group !== options[i - 1]?.group && <p className="px-2.5 pt-2.5 pb-1 text-small font-semibold text-ink-3">{o.group}</p>}
                <div
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onPointerDown={(e) => e.preventDefault()}
                  onPointerMove={() => setActive(i)}
                  onClick={o.run}
                  className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-2.5 py-1.5', i === active && 'bg-hover')}
                >
                  <o.icon size={17} aria-hidden className={cn('shrink-0 text-ink-3', !o.detail && 'text-primary')} />
                  <span className="min-w-0">
                    <span className="block truncate text-body leading-5 font-semibold">{o.label}</span>
                    {o.detail && <span className="block truncate text-small text-ink-3">{o.detail}</span>}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {query && !matches.length && (
            <div className="p-3 text-small text-ink-2">
              <p>We do not know “{query}”. Try a landmark or an area nearby.</p>
              <button type="button" onClick={() => { setOpen(false); setTyped(null); onPickOnMap() }} className="mt-1 min-h-9 font-semibold text-primary hover:underline">Choose on the map instead</button>
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
