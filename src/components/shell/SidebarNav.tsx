import { motion } from 'motion/react'
import { useId } from 'react'
import { NavLink } from 'react-router'
import { navForRole } from '@/config/navigation'
import { CURRENT_PHASE } from '@/config/phases'
import { cn } from '@/lib/cn'
import { glide } from '@/lib/motion'
import { useSession } from '@/store/session'
import { Tooltip } from '../ui/Overlay'

export function SidebarNav({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const id = useId()
  const role = useSession((s) => s.role)
  const groups = navForRole(role)
  // Opened from the bottom bar the menu starts with the person's own screens. The design system goes last.
  if (onNavigate) groups.sort((a, b) => Number(a.id === 'design') - Number(b.id === 'design'))
  return (
    <nav aria-label="Main" className="flex-1 overflow-y-auto overscroll-contain px-3 py-2 [scrollbar-color:var(--side-line)_transparent] [scrollbar-width:thin]">
      {groups.map((group) => (
        <div key={group.id} className="mb-5">
          <h2 className={cn('px-2.5 pb-1.5 font-sans text-small font-normal [font-stretch:100%] text-side-ink-2', collapsed && 'sr-only')}>{group.label}</h2>
          <ul className="grid gap-0.5">
            {group.items.map(({ path, label, icon: Icon, phase }) => {
              const upcoming = phase > CURRENT_PHASE
              return (
                <li key={path}>
                  <Tooltip side="right" disabled={!collapsed} content={upcoming ? `${label}, phase ${phase}` : label}>
                    <NavLink
                      to={path}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          'group relative isolate flex h-10 items-center pointer-coarse:h-11 gap-3 rounded-md px-2.5 text-body transition-colors duration-150 focus-visible:outline-side-accent',
                          collapsed && 'justify-center px-0',
                          isActive ? 'font-semibold text-side-ink' : 'text-side-ink-2 hover:text-side-ink',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <motion.span layoutId={`${id}-active`} transition={glide} className="absolute inset-0 -z-10 rounded-md bg-side-raised" />
                          )}
                          <Icon size={19} strokeWidth={isActive ? 2.25 : 1.85} aria-hidden className={cn('shrink-0 transition-transform duration-200 ease-out group-hover:scale-110', isActive && 'text-side-accent')} />
                          <span className={cn('flex-1 truncate', collapsed && 'sr-only')}>{label}</span>
                          {upcoming && !collapsed && (
                            <span className="tabular text-caption text-side-ink-2" title={`Arrives in phase ${phase}`}>
                              <span aria-hidden>P{phase}</span>
                              <span className="sr-only">Arrives in phase {phase}</span>
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  </Tooltip>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}
