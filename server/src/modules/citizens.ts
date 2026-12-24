import { Router } from 'express'
import type { Deps } from '../core/deps'
import { askingRoutes } from './citizens/asking'
import { commentRoutes } from './citizens/comments'
import { engagementRoutes } from './citizens/engagement'
import { profileRoutes } from './citizens/profile'
import { reportRoutes } from './citizens/reports'
import { travelRoutes } from './citizens/travel'

/** B4. What citizens do: profile, reports, comments, confirmations, notifications, commutes and journeys. */
export const citizensRoutes = (deps: Deps) =>
  Router().use(profileRoutes(deps), reportRoutes(deps), engagementRoutes(deps), commentRoutes(deps), askingRoutes(deps), travelRoutes(deps))
