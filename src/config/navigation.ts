import {
  BadgeCheck, Bell, Bookmark, BrainCircuit, Building2, ChartColumn, ClipboardList,
  FilePlus2, HardHat, Home, Inbox, LayoutDashboard, Map, MapPinned, Route, Scale, ScrollText, Settings,
  ShieldAlert, SlidersHorizontal, User, Users, Wrench, type LucideIcon,
  // Component, Fingerprint, Palette, Shapes, Type, Waypoints,
} from 'lucide-react'
import { matchPath } from 'react-router'
import { can, type Capability } from '@/domain/access'
import type { Role } from '@/domain/types'

export interface NavItem {
  path: string
  label: string
  icon: LucideIcon
  phase: number
  requires: Capability
  summary: string
  /** What the finished screen lets a person do. Shown until the phase is built. */
  features?: string[]
  /** `full` uses the whole window, for maps and other workspaces. */
  layout?: 'full'
}

export interface NavGroup {
  id: string
  label: string
  /** Roles whose sidebar shows this group. Access itself is decided by each item's `requires`. */
  roles: Role[]
  items: NavItem[]
}

// const everyone: Role[] = ['citizen', 'official', 'admin']

export const navGroups: NavGroup[] = [
  // The design system section is switched off. To bring it back, uncomment this group, its icons and `everyone` above,
  // its screens in app/screens.ts, and the links in SiteFooter.tsx and ModulePage.tsx.
  // {
  //   id: 'design',
  //   label: 'Design system',
  //   roles: everyone,
  //   items: [
  //     { path: '/design/brand', label: 'Brand', icon: Fingerprint, phase: 1, requires: 'design.view', summary: 'Logo, lockups and voice' },
  //     { path: '/design/colour', label: 'Colour', icon: Palette, phase: 1, requires: 'design.view', summary: 'Palette, themes and contrast' },
  //     { path: '/design/type', label: 'Typography', icon: Type, phase: 1, requires: 'design.view', summary: 'Typefaces and scale' },
  //     { path: '/design/icons', label: 'Icons', icon: Shapes, phase: 1, requires: 'design.view', summary: 'Icon set and civic symbols' },
  //     { path: '/design/components', label: 'Components', icon: Component, phase: 1, requires: 'design.view', summary: 'Buttons, inputs, cards and more' },
  //     { path: '/design/roles', label: 'Roles and access', icon: Waypoints, phase: 1, requires: 'design.view', summary: 'Who sees what' },
  //   ],
  // },
  {
    id: 'citizen',
    label: 'My city',
    roles: ['citizen'],
    items: [
      { path: '/citizen/feed', label: 'Home feed', icon: Home, phase: 2, requires: 'feed.view', summary: 'What neighbours are reporting nearby', features: ['Scroll incidents from your area with photos and video', 'Confirm a problem you have also seen', 'Comment, follow and save reports'] },
      { path: '/citizen/report', label: 'Report an issue', icon: FilePlus2, phase: 3, requires: 'report.create', summary: 'Send a problem to the right department', features: ['Add a photo or video and a location', 'AI suggests the category, severity and department', 'See similar reports before you submit'] },
      { path: '/citizen/reports', label: 'My reports', icon: ClipboardList, phase: 3, requires: 'report.create', summary: 'Track everything you have reported', features: ['Follow each report on a timeline', 'Confirm or dispute a resolution'] },
      { path: '/citizen/map', label: 'City map', icon: Map, phase: 4, requires: 'map.view', summary: 'Karachi, layer by layer', layout: 'full', features: ['Flood, traffic, waste and outage layers', 'Heatmaps and department boundaries', 'City Pulse Score by district'] },
      { path: '/citizen/commute', label: 'Smart commute', icon: Route, phase: 5, requires: 'commute.plan', summary: 'Routes that avoid trouble', layout: 'full', features: ['Compare routes by time and hazard', 'Save your daily commute and get alerts'] },
      { path: '/citizen/saved', label: 'Saved', icon: Bookmark, phase: 2, requires: 'community.engage', summary: 'Reports you saved or follow', features: ['Keep reports in one place', 'Get told when a followed report changes'] },
      { path: '/citizen/notifications', label: 'Notifications', icon: Bell, phase: 2, requires: 'community.engage', summary: 'Updates on your reports and area', features: ['Status changes, replies and area alerts', 'Filter by type and mark as read'] },
      { path: '/citizen/profile', label: 'Profile', icon: User, phase: 2, requires: 'community.engage', summary: 'Your public civic profile', features: ['Reports, confirmations and areas you follow', 'Edit your details and privacy'] },
    ],
  },
  {
    id: 'department',
    label: 'Department',
    roles: ['official'],
    items: [
      { path: '/department/overview', label: 'Overview', icon: LayoutDashboard, phase: 6, requires: 'queue.manage', summary: 'Today at a glance', features: ['Open, overdue and resolved work', 'What needs a decision first'] },
      { path: '/department/queue', label: 'Incoming reports', icon: Inbox, phase: 6, requires: 'queue.manage', summary: 'New reports, ranked by priority', features: ['AI priority score with its reasons', 'Accept, transfer or return a report'] },
      { path: '/department/work-orders', label: 'Work orders', icon: Wrench, phase: 6, requires: 'evidence.upload', summary: 'Jobs from assignment to evidence', features: ['Post progress updates', 'Upload before and after evidence'] },
      { path: '/department/officers', label: 'Field officers', icon: HardHat, phase: 6, requires: 'officer.assign', summary: 'Who is where, and on what', features: ['Assign by area and workload', 'See active and finished jobs'] },
      { path: '/department/jurisdiction', label: 'Jurisdiction map', icon: MapPinned, phase: 6, requires: 'queue.manage', summary: 'Your reports inside your boundary', layout: 'full', features: ['Reports plotted within your area', 'Flag a report that belongs elsewhere'] },
      { path: '/department/analytics', label: 'Analytics', icon: ChartColumn, phase: 6, requires: 'department.analytics', summary: 'How the department is performing', features: ['Response and resolution times', 'Citizen confirmation rate'] },
    ],
  },
  {
    id: 'admin',
    label: 'Administration',
    roles: ['admin'],
    items: [
      { path: '/admin/overview', label: 'Overview', icon: LayoutDashboard, phase: 7, requires: 'city.analytics', summary: 'The platform at a glance', features: ['City-wide activity and system health', 'Items waiting for an administrator'] },
      { path: '/admin/intelligence', label: 'AI intelligence', icon: BrainCircuit, phase: 7, requires: 'city.analytics', summary: 'What the models are finding', features: ['Emerging clusters and risk by district', 'Model confidence and corrections'] },
      { path: '/admin/moderation', label: 'Moderation queue', icon: ShieldAlert, phase: 7, requires: 'moderation.review', summary: 'Reports the AI was unsure about', features: ['Approve, reject or relabel a report', 'See why the AI flagged it'] },
      { path: '/admin/appeals', label: 'Appeals', icon: Scale, phase: 7, requires: 'moderation.review', summary: 'Citizens asking for a second look', features: ['Compare the decision with the appeal', 'Reply with a reason'] },
      { path: '/admin/analytics', label: 'City analytics', icon: ChartColumn, phase: 7, requires: 'city.analytics', summary: 'Trends across all departments', features: ['Compare districts and departments', 'Export a summary'] },
    ],
  },
  {
    id: 'platform',
    label: 'Platform',
    roles: ['admin'],
    items: [
      { path: '/admin/citizens', label: 'Citizens', icon: Users, phase: 7, requires: 'people.manage', summary: 'Citizen accounts', features: ['Search accounts and review history', 'Suspend or restore access'] },
      { path: '/admin/departments', label: 'Departments', icon: Building2, phase: 7, requires: 'people.manage', summary: 'Departments and their remits', features: ['Add departments and set categories', 'See workload by department'] },
      { path: '/admin/verification', label: 'Official verification', icon: BadgeCheck, phase: 7, requires: 'people.manage', summary: 'Confirm who works where', features: ['Check credentials before granting access', 'Approve or decline requests'] },
      { path: '/admin/rules', label: 'Priority rules', icon: SlidersHorizontal, phase: 7, requires: 'platform.configure', summary: 'How reports are ranked', features: ['Weight severity, confirmations and age', 'Preview the effect before saving'] },
      { path: '/admin/jurisdictions', label: 'Jurisdictions', icon: MapPinned, phase: 7, requires: 'platform.configure', summary: 'Department boundaries', layout: 'full', features: ['Edit boundaries on the map', 'Find gaps and overlaps'] },
      { path: '/admin/audit', label: 'Audit log', icon: ScrollText, phase: 7, requires: 'platform.configure', summary: 'Every administrative action', features: ['Filter by person, action and date', 'Open the record behind an entry'] },
      { path: '/admin/settings', label: 'Settings', icon: Settings, phase: 7, requires: 'platform.configure', summary: 'Platform configuration', features: ['Notifications, retention and demo data', 'Manage integrations'] },
    ],
  },
]

export const navItems = navGroups.flatMap((group) => group.items)

export const navForRole = (role: Role): NavGroup[] =>
  navGroups
    .filter((group) => group.roles.includes(role))
    .map((group) => ({ ...group, items: group.items.filter((item) => can(role, item.requires)) }))

/** One place in the bar at the bottom of a phone. The fifth place is always "More". */
export interface Tab {
  item: NavItem
  /** A name short enough for five to fit side by side. */
  short: string
  /** What this role does most, drawn as the button in the middle. */
  main?: boolean
}

const tabPaths: Record<Role, { path: string; short: string; main?: boolean }[]> = {
  citizen: [{ path: '/citizen/feed', short: 'Home' }, { path: '/citizen/map', short: 'Map' }, { path: '/citizen/report', short: 'Report', main: true }, { path: '/citizen/commute', short: 'Commute' }],
  official: [{ path: '/department/overview', short: 'Overview' }, { path: '/department/queue', short: 'Queue' }, { path: '/department/work-orders', short: 'Jobs' }, { path: '/department/jurisdiction', short: 'Map' }],
  admin: [{ path: '/admin/overview', short: 'Overview' }, { path: '/admin/moderation', short: 'Moderate' }, { path: '/admin/intelligence', short: 'AI' }, { path: '/admin/audit', short: 'Audit' }],
}

/** The four main screens of a role. Taken from the menu, so a role never sees a place it may not open. */
export const tabsFor = (role: Role): Tab[] =>
  tabPaths[role].flatMap(({ path, ...rest }) => {
    const item = navItems.find((i) => i.path === path)
    return item && can(role, item.requires) ? [{ item, ...rest }] : []
  })

/** Screens reached from another screen, so they have no sidebar entry of their own. */
export interface ChildScreen {
  path: string
  parent: string
  requires: Capability
  label: string
}

export const childScreens: ChildScreen[] = [
  { path: '/citizen/incidents/:id', parent: '/citizen/feed', requires: 'feed.view', label: 'Report' },
  { path: '/citizen/people/:id', parent: '/citizen/feed', requires: 'feed.view', label: 'Neighbour' },
  { path: '/citizen/search', parent: '/citizen/feed', requires: 'feed.view', label: 'Search' },
  { path: '/citizen/report/sent/:id', parent: '/citizen/report', requires: 'report.create', label: 'Sent' },
  { path: '/citizen/reports/:id', parent: '/citizen/reports', requires: 'report.create', label: 'Track' },
  { path: '/department/work-orders/:id', parent: '/department/work-orders', requires: 'queue.manage', label: 'Work order' },
]

/** Finds the screen at an address, including child screens. */
export function locate(pathname: string) {
  const child = childScreens.find((c) => matchPath(c.path, pathname))
  const item = itemAt(child?.parent ?? pathname)
  return { item, child, requires: (child ?? item)?.requires, label: (child ?? item)?.label }
}

export const groupOf = (path: string) => navGroups.find((g) => g.items.some((i) => i.path === path))
export const itemAt = (path: string) => navItems.find((i) => i.path === path)
