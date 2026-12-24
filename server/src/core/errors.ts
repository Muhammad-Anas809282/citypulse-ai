import type { ErrorRequestHandler, RequestHandler } from 'express'

/** A refusal the person can understand. `message` is shown as written, so it uses the plain words of the screens. */
export class Refusal extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly fields?: Record<string, string>) {
    super(message)
  }
}
export const refuse = {
  invalid: (message: string, fields?: Record<string, string>) => new Refusal(400, 'invalid', message, fields),
  signIn: () => new Refusal(401, 'sign_in', 'Sign in first.'),
  forbidden: (message = 'You may not do this.') => new Refusal(403, 'forbidden', message),
  missing: (what = 'This') => new Refusal(404, 'missing', `${what} is not here any more.`),
  /** Somebody else was faster, or the state no longer allows it. */
  conflict: (message = 'This changed while you were looking at it. Open it again.') => new Refusal(409, 'conflict', message),
  tooMany: (seconds: number) => new Refusal(429, 'too_many', `That was too often. Try again in ${seconds < 90 ? 'a minute' : `${Math.ceil(seconds / 60)} minutes`}.`),
  notReady: (message: string) => new Refusal(503, 'not_ready', message),
}

export const nothingHere: RequestHandler = () => {
  throw refuse.missing('This address')
}

/** Every failure leaves here in one shape: { code, message, fields? }. Surprises are logged by request, and never described to the caller. */
export const answerErrors = (log: (line: Record<string, unknown>) => void): ErrorRequestHandler => (error, req, res, next) => {
  if (res.headersSent) return next(error)
  if (error instanceof Refusal) return void res.status(error.status).json({ code: error.code, message: error.message, ...(error.fields && { fields: error.fields }) })
  const status = typeof error?.status === 'number' && error.status >= 400 && error.status < 500 ? error.status : 500
  if (status === 500) log({ level: 'error', request: res.locals.requestId, route: `${req.method} ${req.path}`, error: String(error?.stack ?? error) })
  res.status(status).json(status === 500 ? { code: 'broken', message: 'Something went wrong on our side. Try again in a moment.' } : { code: 'invalid', message: 'We could not read that request.' })
}
