import { Check, Minus } from 'lucide-react'
import { Reveal } from '@/components/motion/Reveal'
import { useRoleSwitch } from '@/components/shell/useRoleSwitch'
import { PageHeader, Section } from '@/components/PageHeader'
import { Badge, Button, Card, Table } from '@/components/ui'
import { navForRole } from '@/config/navigation'
import { roleConfig, roles } from '@/config/roles'
import { can, capabilities, type Capability } from '@/domain/access'
import type { Role } from '@/domain/types'
import { cn } from '@/lib/cn'
import { useSession } from '@/store/session'

const rows = Object.keys(capabilities) as Capability[]

function RoleCard({ role, active, onSelect }: { role: Role; active: boolean; onSelect: () => void }) {
  const { icon: Icon, label, purpose } = roleConfig[role]
  const items = navForRole(role).filter((g) => g.id !== 'design').flatMap((g) => g.items)
  return (
    <Card className={cn('flex flex-col', active && 'border-primary ring-1 ring-primary')}>
      <div className="flex items-start justify-between gap-3">
        <Icon size={28} strokeWidth={1.7} aria-hidden className="text-primary" />
        {active && <Badge tone="primary" icon={Check}>Current</Badge>}
      </div>
      <h2 className="mt-4 text-h2">{label}</h2>
      <p className="mt-1 text-body text-ink-2">{purpose}</p>
      <ul className="mt-4 mb-5 flex flex-wrap gap-1.5">
        {items.map((i) => <li key={i.path}><Badge>{i.label}</Badge></li>)}
      </ul>
      <Button variant={active ? 'secondary' : 'primary'} disabled={active} onClick={onSelect} className="mt-auto w-full">
        {active ? 'You are viewing this role' : `View as ${label.toLowerCase()}`}
      </Button>
    </Card>
  )
}

export default function Roles() {
  const role = useSession((s) => s.role)
  const switchRole = useRoleSwitch()
  return (
    <>
      <PageHeader title="Roles and access" description="One platform, three points of view. Switching role changes the sidebar, the main action and what opens." />
      <Reveal stagger className="grid items-stretch gap-5 lg:grid-cols-3">
        {roles.map((r) => <RoleCard key={r} role={r} active={r === role} onSelect={() => switchRole(r)} />)}
      </Reveal>
      <Section title="What each role can do" description="Screens check a capability, not a role name. Real permissions can replace this table without touching the interface.">
        <Card>
          <Table
            caption="Capabilities by role"
            rows={rows}
            rowKey={(c) => c}
            columns={[
              { key: 'capability', header: 'Capability', cell: (c) => capabilities[c], className: 'min-w-56' },
              ...roles.map((r) => ({
                key: r,
                header: roleConfig[r].label,
                className: 'text-center',
                cell: (c: Capability) => can(r, c)
                  ? <Check size={19} strokeWidth={2.5} aria-label="Yes" className="sm:mx-auto text-success" />
                  : <Minus size={17} aria-label="No" className="sm:mx-auto text-ink-3 opacity-60" />,
              })),
            ]}
          />
        </Card>
      </Section>
    </>
  )
}
