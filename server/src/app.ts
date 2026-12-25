import express, { Router, type Express } from 'express'
import helmet from 'helmet'
import type { Deps } from './core/deps'
import { answerErrors, nothingHere } from './core/errors'
import { logRequests, onlyOurSite, tagRequests, visitorOf } from './core/http'
import { ceiling } from './core/limits'
import { ticketRoutes } from './core/live'
import { findWho } from './core/who'
import { adminRoutes } from './modules/admin'
import { aiRoutes } from './modules/ai'
import { authRoutes } from './modules/auth'
import { citizensRoutes } from './modules/citizens'
import { deskRoutes } from './modules/desk'
import { mediaRoutes } from './modules/media'
import { pushRoutes } from './modules/push'
import { readingRoutes } from './modules/reading'

/** The whole server as one function of what it uses. */
export function createApp(deps: Deps): Express {
  const app = express()
  app.disable('x-powered-by')
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } } }))
  app.use(tagRequests)
  app.get('/healthz', async (_req, res) => {
    const alive = await deps.db.command({ ping: 1 }).then(() => true, () => false)
    res.status(alive ? 200 : 503).json({ ok: alive })
  })
  const api = Router()
  api.use(logRequests(deps), ceiling(deps, (req) => visitorOf(req, deps)), onlyOurSite(deps), express.json({ limit: '64kb' }), findWho(deps))
  api.use(ticketRoutes(deps), authRoutes(deps), readingRoutes(deps), citizensRoutes(deps), mediaRoutes(deps), deskRoutes(deps), adminRoutes(deps), aiRoutes(deps), pushRoutes(deps))
  app.use('/api/v1', api)
  app.use(nothingHere)
  app.use(answerErrors(deps.log))
  return app
}
