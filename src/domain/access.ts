import type { Role } from './types'

/**
 * Capability-based access. Screens ask "can this role do X", never "is this role Y",
 * so real permissions from an auth service can replace this table without touching UI.
 */
export const capabilities = {
  'design.view': 'View the design system',
  'feed.view': 'Browse the community feed',
  'community.engage': 'Confirm, comment on, save and follow reports',
  'report.create': 'Submit a report',
  'report.confirm': 'Confirm a resolution',
  'map.view': 'Explore the city map',
  'commute.plan': 'Plan a commute',
  'queue.manage': 'Work the department queue',
  'officer.assign': 'Assign field officers',
  'evidence.upload': 'Upload resolution evidence',
  'department.analytics': 'See department analytics',
  'people.manage': 'Manage citizens and officials',
  'moderation.review': 'Review AI moderation and appeals',
  'city.analytics': 'See city-wide intelligence',
  'platform.configure': 'Change rules, boundaries and settings',
} as const

export type Capability = keyof typeof capabilities

const grants: Record<Role, readonly Capability[]> = {
  citizen: ['design.view', 'feed.view', 'community.engage', 'report.create', 'report.confirm', 'map.view', 'commute.plan'],
  official: [
    'design.view',
    'feed.view',
    'map.view',
    'queue.manage',
    'officer.assign',
    'evidence.upload',
    'department.analytics',
  ],
  admin: [
    'design.view',
    'feed.view',
    'map.view',
    'people.manage',
    'moderation.review',
    'city.analytics',
    'platform.configure',
  ],
}

export const can = (role: Role, capability: Capability) => grants[role].includes(capability)

export const rolesWith = (capability: Capability) =>
  (Object.keys(grants) as Role[]).filter((role) => can(role, capability))
