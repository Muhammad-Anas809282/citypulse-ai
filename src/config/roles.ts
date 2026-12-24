import { Building2, ShieldCheck, User, type LucideIcon } from 'lucide-react'
import type { Role } from '@/domain/types'

interface RoleConfig {
  label: string
  icon: LucideIcon
  purpose: string
  /** The one action this role takes most. Always available in the top bar. */
  primaryAction: { label: string; path: string }
}

export const roleConfig: Record<Role, RoleConfig> = {
  citizen: {
    label: 'Citizen',
    icon: User,
    purpose: 'Reports problems, confirms fixes and plans safer journeys.',
    primaryAction: { label: 'Report an issue', path: '/citizen/report' },
  },
  official: {
    label: 'Department official',
    icon: Building2,
    purpose: 'Works the queue, assigns field officers and proves the fix.',
    primaryAction: { label: 'Open queue', path: '/department/queue' },
  },
  admin: {
    label: 'Super admin',
    icon: ShieldCheck,
    purpose: 'Runs the platform, checks the AI and keeps the rules fair.',
    primaryAction: { label: 'Review moderation', path: '/admin/moderation' },
  },
}

export const roles = Object.keys(roleConfig) as Role[]
