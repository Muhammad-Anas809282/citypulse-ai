import { Router } from 'express'
import type { Deps } from '../core/deps'
import { departmentRoutes } from './admin/departments'
import { moderationRoutes } from './admin/moderation'
import { peopleRoutes } from './admin/people'
import { platformRoutes } from './admin/platform'
import { proposalRoutes } from './admin/proposals'
import { readRoutes } from './admin/reads'

/** B7. Administration: moderation, appeals, staff, people, rules, zones, settings, audit. */
export const adminRoutes = (deps: Deps) => Router().use(readRoutes(deps), moderationRoutes(deps), peopleRoutes(deps), departmentRoutes(deps), platformRoutes(deps), proposalRoutes(deps))
