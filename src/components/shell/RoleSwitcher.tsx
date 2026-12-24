import { Activity, ArrowLeftRight, Check, ChevronsUpDown, CirclePlay, Globe, LogIn, LogOut } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useNavigate } from 'react-router'
import { demoPath } from '@/config/public'
import { roleConfig, roles } from '@/config/roles'
import type { CityDataSource } from '@/data/source'
import { useCityData } from '@/data/useCityData'
import type { Role } from '@/domain/types'
import { cn } from '@/lib/cn'
import { isLive } from '@/lib/mode'
import { useHeartbeat } from '@/store/heartbeat'
import { useViewer } from '@/store/community'
import { useAdminPerson, useDepartment, useOfficial } from '@/store/directory'
import { useSession } from '@/store/session'
import { staffSignInPath } from '../department/paths'
import { Avatar } from '../ui/Avatar'
import { useRoleSwitch } from './useRoleSwitch'

const allPersonas = (source: CityDataSource) => Promise.all((isLive ? [] : roles).map((role) => source.getPersona(role)))

export function RoleSwitcher({ collapsed }: { collapsed?: boolean }) {
  const { role, signOut, signOutStaff } = useSession()
  const official = useOfficial()
  const admin = useAdminPerson()
  const department = useDepartment(official?.departmentId ?? '')
  const viewer = useViewer()
  const navigate = useNavigate()
  const { still, setStill } = useHeartbeat()
  const switchRole = useRoleSwitch()
  const { data: personas } = useCityData(allPersonas)
  const guest = role === 'citizen' ? !viewer : role === 'official' ? !official : !admin
  const persona = personas?.find((p) => p.role === role)
  const name = guest ? 'Guest' : (viewer?.name ?? official?.name ?? admin?.name ?? persona?.name ?? '')
  const subtitle = guest ? 'Not signed in' : department ? `${official?.title}, ${department.shortName}` : admin ? admin.title : roleConfig[role].label
  const own = (r: Role) => (r === 'citizen' && viewer ? { name: viewer.name, area: viewer.homeArea ?? 'Karachi' } : r === 'official' && official && department ? { name: official.name, area: department.shortName } : r === 'admin' && admin ? { name: admin.name } : {})

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={isLive ? `Account: ${name}, ${subtitle}` : `Demo account: ${name}, ${subtitle}. Switch role`}
        className={cn('flex w-full items-center gap-3 rounded-md p-2 text-left transition-colors duration-150 hover:bg-side-raised focus-visible:outline-side-accent data-[state=open]:bg-side-raised', collapsed && 'justify-center')}
      >
        <Avatar name={name} className="bg-side-accent text-side" />
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-body leading-5 font-semibold text-side-ink">{name || '\u00a0'}</span>
              <span className="block truncate text-small leading-4.5 text-side-ink-2">{subtitle}</span>
            </span>
            <ChevronsUpDown size={17} aria-hidden className="shrink-0 text-side-ink-2" />
          </>
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content side="top" align="start" sideOffset={8} collisionPadding={12} className="layer-pop z-60 w-76 rounded-lg border border-line bg-surface p-1.5 shadow-float">
          {!isLive && <DropdownMenu.Label className="px-2.5 pt-1.5 pb-2 text-small text-ink-3">View the platform as. These are fictional demo accounts.</DropdownMenu.Label>}
          <DropdownMenu.RadioGroup value={guest ? '' : role} onValueChange={(v) => switchRole(v as Role)}>
            {personas?.map((p) => ({ ...p, ...own(p.role) })).map((p) => (
              <DropdownMenu.RadioItem key={p.id} value={p.role} className="flex items-center gap-3 rounded-md p-2.5 outline-none data-[highlighted]:bg-hover">
                <Avatar name={p.name} />
                <span className="min-w-0 flex-1">
                  <span className="block text-body leading-5 font-semibold">{roleConfig[p.role].label}</span>
                  <span className="block truncate text-small text-ink-3">{p.name}, {p.area}</span>
                </span>
                <DropdownMenu.ItemIndicator><Check size={18} aria-hidden className="text-primary" /></DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          {!isLive && <DropdownMenu.Separator className="my-1.5 h-px bg-line" />}
          <DropdownMenu.Item onSelect={() => navigate(demoPath)} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2.5 text-body font-semibold outline-none data-[highlighted]:bg-hover"><CirclePlay size={18} aria-hidden className="text-ink-3" />Guided demo</DropdownMenu.Item>
          <DropdownMenu.Item onSelect={() => navigate('/')} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2.5 text-body font-semibold outline-none data-[highlighted]:bg-hover"><Globe size={18} aria-hidden className="text-ink-3" />Public website</DropdownMenu.Item>
          <DropdownMenu.CheckboxItem checked={!still} onCheckedChange={(moving) => setStill(!moving)} onSelect={(e) => e.preventDefault()} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2.5 text-body font-semibold outline-none data-[highlighted]:bg-hover motion-reduce:hidden">
            <Activity size={18} aria-hidden className="text-ink-3" /><span className="flex-1">Moving logo</span>
            <DropdownMenu.ItemIndicator><Check size={18} aria-hidden className="text-primary" /></DropdownMenu.ItemIndicator>
          </DropdownMenu.CheckboxItem>
          {role === 'citizen' && (
            <>
              <DropdownMenu.Item
                onSelect={() => { if (!guest) signOut(); navigate('/sign-in') }}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2.5 text-body font-semibold outline-none data-[highlighted]:bg-hover"
              >
                {guest ? <LogIn size={18} aria-hidden className="text-ink-3" /> : <LogOut size={18} aria-hidden className="text-ink-3" />}
                {guest ? 'Sign in' : 'Sign out'}
              </DropdownMenu.Item>
            </>
          )}
          {role !== 'citizen' && !guest && (
            <>
              <DropdownMenu.Item onSelect={() => navigate(`${staffSignInPath()}?switch`)} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2.5 text-body font-semibold outline-none data-[highlighted]:bg-hover"><ArrowLeftRight size={18} aria-hidden className="text-ink-3" />Change desk</DropdownMenu.Item>
              <DropdownMenu.Item onSelect={() => { signOutStaff(); navigate(staffSignInPath()) }} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2.5 text-body font-semibold outline-none data-[highlighted]:bg-hover"><LogOut size={18} aria-hidden className="text-ink-3" />Sign out</DropdownMenu.Item>
            </>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
