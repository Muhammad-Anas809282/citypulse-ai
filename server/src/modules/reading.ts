import { Router } from 'express'
import type { Deps } from '../core/deps'
import { read } from '../core/http'
import { withAuthors } from '../core/views'
import { needCitizen, who } from '../core/who'
import { city, directory, MapQuery, onMap, publicPlatform, pulseHistory, PulseQuery, todayCounter } from './reading/city'
import { commentsOn, feed, FeedQuery, oneReport, voices, work } from './reading/feed'
import { profile } from './reading/profile'
import { search, SearchQuery } from './reading/search'

/** B3. Public reading: directory, reports, comments, people, search, city, public counts. */
export const readingRoutes = (deps: Deps) => {
  const today = todayCounter(deps)
  return Router()
    .get('/directory', async (_req, res) => void res.json(await directory(deps, who(res))))
    .get('/reports', async (req, res) => {
      const query = read(FeedQuery, req.query)
      // "Mine" is whoever the session says, never an id from the address.
      const mine = query.author ? needCitizen(res).citizenId : undefined
      res.json(await feed(deps, who(res), query, mine))
    })
    .get('/me/work', async (_req, res) => void res.json(await work(deps, who(res))))
    .get('/reports/:id', async (req, res) => {
      const { reports: [report], people } = await withAuthors(deps, [await oneReport(deps, who(res), req.params.id)], who(res))
      res.json({ report, people })
    })
    .get('/reports/:id/comments', async (req, res) => {
      const { _id } = await oneReport(deps, who(res), req.params.id)
      res.json(await voices(deps, await commentsOn(deps, [_id]), who(res)))
    })
    .get('/citizens/:id', async (req, res) => void res.json(await profile(deps, who(res), req.params.id)))
    .get('/search', async (req, res) => void res.json(await search(deps, who(res), read(SearchQuery, req.query).q)))
    .get('/city', async (_req, res) => void res.json(await city(deps, who(res))))
    .get('/city/pulse', async (req, res) => void res.json({ pulseHistory: await pulseHistory(deps, read(PulseQuery, req.query).days) }))
    .get('/platform/public', async (_req, res) => void res.json(await publicPlatform(deps)))
    .get('/public/today', async (_req, res) => void res.json(await today()))
    .get('/map/reports', async (req, res) => void res.json(await onMap(deps, who(res), read(MapQuery, req.query).bbox)))
}
