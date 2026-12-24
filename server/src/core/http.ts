import { randomUUID } from 'node:crypto'
import type { Request, RequestHandler, Response } from 'express'
import type { z } from 'zod'
import { hashOf, same } from './crypto'
import { isTaken } from './db'
import type { Deps } from './deps'
import { Refusal, refuse } from './errors'

/** Reads what was sent. Unknown fields are refused by using `z.strictObject` in the shape. */
export function read<S extends z.ZodType>(shape: S, value: unknown): z.output<S> {
  const got = shape.safeParse(value ?? {})
  if (got.success) return got.data
  const fields = Object.fromEntries(got.error.issues.map((i) => [i.path.join('.') || 'body', i.message]))
  throw refuse.invalid('Something in that request is not right.', fields)
}

/** The visitor's own address. Only believed when our site vouches for the request. */
export function visitorOf(req: Request, deps: Pick<Deps, 'config'>): string {
  const said = req.get('x-proxy-secret')
  const { PROXY_SECRET } = deps.config
  const vouched = Boolean(PROXY_SECRET && said && same(said, PROXY_SECRET))
  return (vouched ? req.get('x-forwarded-for')?.split(',')[0]?.trim() : undefined) ?? req.socket.remoteAddress ?? 'unknown'
}

export const tagRequests: RequestHandler = (_req, res, next) => {
  res.locals.requestId = randomUUID()
  res.set('X-Request-Id', res.locals.requestId)
  res.set('Cache-Control', 'no-store')
  next()
}

/** One line for each request: no bodies, addresses, codes or cookies. */
export const logRequests = (deps: Deps): RequestHandler => (req, res, next) => {
  const from = performance.now()
  res.on('finish', () => deps.log({ level: 'info', request: res.locals.requestId, route: `${req.method} ${req.baseUrl}${req.route?.path ?? req.path.replace(/[\w-]{12,}/g, ':id')}`, status: res.statusCode, ms: Math.round(performance.now() - from) }))
  next()
}

/** Another website cannot add a header of its own, or lie about where it is. */
export const onlyOurSite = (deps: Deps): RequestHandler => (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  const origin = req.get('origin')
  if (req.get('x-citypulse') !== '1' || (origin ? !deps.config.SITE_ORIGINS.includes(origin) : deps.config.NODE_ENV === 'production')) throw refuse.forbidden('That request did not come from CityPulse.')
  next()
}

/**
 * Makes a repeated POST answer the same thing instead of doing it twice. A phone that lost its signal
 * sends the same `Idempotency-Key` again. Put it on routes that create something, after the person is known.
 */
export const onceOnly = (deps: Deps) => async (req: Request, res: Response, work: () => Promise<{ status?: number; body: unknown }>): Promise<void> => {
  const key = req.get('idempotency-key')
  const answer = async () => {
    const { status = 200, body } = await work()
    return { status, body: body ?? null }
  }
  if (!key) {
    const { status, body } = await answer()
    return void res.status(status).json(body)
  }
  if (key.length > 100) throw refuse.invalid('That key is too long.')
  const { sessionId = visitorOf(req, deps) } = res.locals.who ?? {}
  const _id = hashOf(deps.config.APP_SECRET, 'once', `${sessionId}|${req.method}|${req.baseUrl}${req.path}|${key}`)
  const seen = deps.on('idempotency')
  try {
    await seen.insertOne({ _id, status: 0, body: null, expiresAt: new Date(deps.now() + 86_400_000) })
  } catch (error) {
    if (!isTaken(error)) throw error
    const before = await seen.findOne({ _id })
    if (!before?.status) throw new Refusal(409, 'in_progress', 'This is already being sent.')
    return void res.status(before.status).json(before.body)
  }
  try {
    const { status, body } = await answer()
    await seen.updateOne({ _id }, { $set: { status, body } })
    res.status(status).json(body)
  } catch (error) {
    await seen.deleteOne({ _id })
    throw error
  }
}
