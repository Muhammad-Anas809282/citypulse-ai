import { Router } from 'express'
import type { Deps } from '../core/deps'
import { onceOnly, read } from '../core/http'
import { needOfficial } from '../core/who'
import { makeMove, Move } from './desk/moves'
import { putNotice, RoadNotice, takeDownNotice } from './desk/notices'
import { addLine, Changes, changeOrder, Line } from './desk/orders'
import { deskOf, historyOf, markSeen } from './desk/reading'
import { postUpdate, remind, Reminder, Update } from './desk/telling'
import { Nothing, setShift, Shift } from './desk/crew'

/**
 * A department at work: queue, orders, officers, proof, updates, road notices. Officials only, and which
 * department they act for is always read from their session.
 */
export const deskRoutes = (deps: Deps) =>
  Router()
    .get('/desk', async (_req, res) => void res.json(await deskOf(deps, needOfficial(res, 'queue.manage'))))
    .get('/desk/history', async (_req, res) => void res.json(await historyOf(deps, needOfficial(res, 'department.analytics'))))
    .put('/desk/seen', async (req, res) => {
      const desk = needOfficial(res, 'queue.manage')
      read(Nothing, req.body)
      res.json(await markSeen(deps, desk))
    })
    .post('/reports/:id/moves', async (req, res) => {
      const desk = needOfficial(res, 'queue.manage')
      await onceOnly(deps)(req, res, async () => ({ body: await makeMove(deps, desk, req.params.id, read(Move, req.body)) }))
    })
    .post('/reports/:id/updates', async (req, res) => {
      const desk = needOfficial(res, 'queue.manage')
      await onceOnly(deps)(req, res, async () => ({ status: 201, body: await postUpdate(deps, desk, req.params.id, read(Update, req.body)) }))
    })
    .post('/reports/:id/reminders', async (req, res) => {
      const desk = needOfficial(res, 'queue.manage')
      await onceOnly(deps)(req, res, async () => ({ status: 201, body: await remind(deps, desk, req.params.id, read(Reminder, req.body)) }))
    })
    .patch('/orders/:reportId', async (req, res) => {
      const desk = needOfficial(res, 'officer.assign')
      res.json(await changeOrder(deps, desk, req.params.reportId, read(Changes, req.body)))
    })
    .post('/orders/:reportId/log', async (req, res) => {
      const desk = needOfficial(res, 'queue.manage')
      await onceOnly(deps)(req, res, async () => ({ status: 201, body: await addLine(deps, desk, req.params.reportId, read(Line, req.body)) }))
    })
    .patch('/officers/:id', async (req, res) => {
      const desk = needOfficial(res, 'officer.assign')
      res.json(await setShift(deps, desk, req.params.id, read(Shift, req.body)))
    })
    .put('/reports/:id/road-notice', async (req, res) => {
      const desk = needOfficial(res, 'queue.manage')
      res.json(await putNotice(deps, desk, req.params.id, read(RoadNotice, req.body)))
    })
    .delete('/reports/:id/road-notice', async (req, res) => {
      const desk = needOfficial(res, 'queue.manage')
      await takeDownNotice(deps, desk, req.params.id)
      res.status(204).end()
    })
