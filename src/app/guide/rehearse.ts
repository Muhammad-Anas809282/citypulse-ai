import { story } from '@/config/story'
import { routeService } from '@/data/routing/service'
import { storyCommuteId } from '@/data/story'
import { roadsNow } from '@/store/roads'
import { useTravel } from '@/store/travel'
import { preload } from '../screens'
import { resultOf } from './script'

/** What the screens of the story fetch only when they are opened. */
const parts = [
  () => import('@/components/map/PinMap'),
  () => import('@/components/explorer/PulseTrend'),
  () => import('@/components/department/charts'),
  () => import('@/components/shell/DeskBell'),
  () => import('@/components/shell/AdminBell'),
  () => import('@/data/history'),
  () => import('@/data/modelRuns'),
]

/**
 * Fetches everything the story will need while its first step is still being read, so a weak connection on a stage
 * cannot stop it half way. The route planner and its roads wake up as well, which would otherwise take a while.
 */
export function rehearse() {
  // The report does not exist yet, so its own screens are named here. Any number will do.
  const own = ['/citizen/report', '/citizen/report/sent/x', '/citizen/reports/x', '/citizen/incidents/x', '/department/queue', '/department/work-orders/x']
  const screens = [...own, ...story.map((s) => resultOf(s.id).path.split('?')[0]!)]
  new Set(screens).forEach((path) => preload(path, { asked: true }))
  parts.forEach((part) => void part().catch(() => undefined))
  const city = roadsNow()
  const walk = useTravel.getState().commutes.find((c) => c.id === storyCommuteId)
  if (city && walk) void routeService.plan({ from: walk.from, to: walk.to, by: walk.by, leaveIn: 0 }, city, { brief: true }).catch(() => undefined)
}
