import { CirclePlay, CornerDownLeft, Globe, Keyboard, MapPin, Monitor, Moon, Search, Sun, User, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { navForRole } from '@/config/navigation'
import { demoPath } from '@/config/public'
import { roleConfig, roles } from '@/config/roles'
import { can } from '@/domain/access'
import { searchCommunity } from '@/domain/community'
import { cn } from '@/lib/cn'
import { isLive } from '@/lib/mode'
import { useCommunity, usePublicReports } from '@/store/community'
import { useDirectory, useOfficial } from '@/store/directory'
import { useSession } from '@/store/session'
import { useTheme } from '@/store/theme'
import { useUi } from '@/store/ui'
import { areaPath, personPath, reportPath } from '../community/parts'
import { jobPath } from '../department/paths'
import { categoryIcon } from '../ui/civic'
import { useRoleSwitch } from './useRoleSwitch'

interface Command {
  id: string
  label: string
  detail: string
  group: string
  icon: LucideIcon
  run: () => void
}

function useCommands(): Command[] {
  const navigate = useNavigate()
  const role = useSession((s) => s.role)
  const setPreference = useTheme((s) => s.setPreference)
  const switchRole = useRoleSwitch()
  const setKeysOpen = useUi((s) => s.setKeysOpen)
  return [
    ...navForRole(role).flatMap((g) =>
      g.items.map((i) => ({ id: i.path, label: i.label, detail: i.summary, group: g.label, icon: i.icon, run: () => navigate(i.path) })),
    ),
    ...roles.filter((r) => !isLive && r !== role).map((r) => ({
      id: `role-${r}`, label: `View as ${roleConfig[r].label.toLowerCase()}`, detail: roleConfig[r].purpose, group: 'Switch role', icon: roleConfig[r].icon, run: () => switchRole(r),
    })),
    { id: 'guided-demo', label: 'Guided demo', detail: 'One report through all fifteen steps, in three minutes', group: 'Pages', icon: CirclePlay, run: () => navigate(demoPath) },
    { id: 'public-site', label: 'Public website', detail: 'What visitors see before they come in', group: 'Pages', icon: Globe, run: () => navigate('/') },
    { id: 'keys', label: 'Keyboard shortcuts', detail: 'Everything the keyboard can do', group: 'Help', icon: Keyboard, run: () => setKeysOpen(true) },
    { id: 'theme-light', label: 'Light theme', detail: 'Bright surfaces for daytime', group: 'Appearance', icon: Sun, run: () => setPreference('light') },
    { id: 'theme-dark', label: 'Dark theme', detail: 'Low glare for control rooms', group: 'Appearance', icon: Moon, run: () => setPreference('dark') },
    { id: 'theme-system', label: 'Match my device', detail: 'Follow the system theme', group: 'Appearance', icon: Monitor, run: () => setPreference('system') },
  ]
}

const PER_GROUP = 4

/** Reports, people and areas that match, with a way to see the rest. */
function useCommunityMatches(query: string): Command[] {
  const navigate = useNavigate()
  const role = useSession((s) => s.role)
  const citizens = useCommunity((s) => s.citizens)
  const reports = usePublicReports()
  const { areas, categories } = useDirectory()
  const desk = useOfficial()?.departmentId
  const text = query.trim()
  if (text.length < 2 || !can(role, 'feed.view')) return []
  const found = searchCommunity(text, { reports, citizens }, areas, categories)
  const total = found.reports.length + found.people.length + found.areas.length
  const go = (path: string) => () => navigate(path)
  return [
    ...found.reports.slice(0, PER_GROUP).map((r) => ({ id: r.id, label: r.title, detail: r.area, group: 'Reports', icon: categoryIcon[r.category], run: go(r.departmentId === desk ? jobPath(r.id) : reportPath(r.id)) })),
    ...found.people.slice(0, PER_GROUP).map((c) => ({ id: `person-${c.id}`, label: c.name, detail: c.homeArea ?? 'Karachi', group: 'People', icon: User, run: go(role === 'admin' ? `/admin/citizens?citizen=${c.id}` : personPath(c.id)) })),
    ...found.areas.slice(0, PER_GROUP).map((a) => ({ id: `area-${a.replace(/\W+/g, '-')}`, label: a, detail: 'See its reports', group: 'Areas', icon: MapPin, run: go(areaPath(a)) })),
    ...(total > 0 ? [{ id: 'all-results', label: total === 1 ? 'See this in search' : `See all ${total} results`, detail: text, group: 'Search', icon: Search, run: go(`/citizen/search?q=${encodeURIComponent(text)}`) }] : []),
  ]
}

/** What the search window holds. A file of its own, fetched after the first screen, because most visits never search. */
export default function PaletteBody({ close }: { close: () => void }) {
  const id = useId()
  const commands = useCommands()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  const community = useCommunityMatches(query)
  const screens = commands.filter((c) => {
    const text = `${c.label} ${c.detail} ${c.group}`.toLowerCase()
    return terms.every((t) => text.includes(t))
  })
  const results = [...community, ...screens]
  const current = results[active]

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const choose = (command: Command) => {
    close()
    command.run()
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (step && results.length) {
      e.preventDefault()
      setActive((i) => (i + step + results.length) % results.length)
    } else if (e.key === 'Enter' && current) {
      e.preventDefault()
      choose(current)
    }
  }

  return (
    <>
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search size={20} aria-hidden className="shrink-0 text-ink-3" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-activedescendant={current ? `${id}-${current.id}` : undefined}
          aria-label="Search reports, people, areas and screens"
          placeholder="Search reports, people, areas and screens"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActive(0) }}
          onKeyDown={onKeyDown}
          className="h-14 w-full bg-transparent text-[1rem] outline-none placeholder:text-ink-3"
        />
      </div>
      <div ref={listRef} id={`${id}-list`} role="listbox" aria-label="Results" className="max-h-[min(24rem,60dvh)] overscroll-contain overflow-y-auto p-2">
        {results.map((c, i) => (
          <div key={c.id} role="presentation">
            {results[i - 1]?.group !== c.group && <p role="presentation" className="px-2.5 pt-2.5 pb-1 text-small text-ink-3">{c.group}</p>}
            <div
              id={`${id}-${c.id}`}
              role="option"
              aria-selected={i === active}
              onPointerMove={() => i !== active && setActive(i)}
              onClick={() => choose(c)}
              className={cn('flex min-h-11 items-center gap-3 rounded-md px-2.5 py-1.5', i === active && 'bg-hover')}
            >
              <c.icon size={18} aria-hidden className="shrink-0 text-ink-2" />
              <span className="min-w-0 shrink-0 truncate font-semibold max-sm:shrink">{c.label}</span>
              <span className="min-w-0 flex-1 truncate text-small text-ink-3">{c.detail}</span>
              {i === active && <CornerDownLeft size={16} aria-hidden className="shrink-0 text-ink-3" />}
            </div>
          </div>
        ))}
        {results.length === 0 && (
          <p role="status" className="px-3 py-8 text-center text-body text-ink-2">Nothing matches “{query}”. Try a problem such as “water”, an area, or a screen name.</p>
        )}
      </div>
    </>
  )
}
