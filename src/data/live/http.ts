/** The one way a live build talks to the server. */

/** A refusal from the server. `message` can be shown as it is. */
export class ServerRefusal extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly fields?: Record<string, string>) {
    super(message)
  }
}

const PATIENCE = 15_000

async function call<T>(method: string, path: string, body?: unknown, { signal, key }: { signal?: AbortSignal; key?: string } = {}): Promise<T> {
  const limit = AbortSignal.timeout(PATIENCE)
  const res = await fetch(`/api/v1${path}`, {
    method,
    credentials: 'same-origin',
    headers: { 'X-CityPulse': '1', ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(key && { 'Idempotency-Key': key }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, limit]) : limit,
  })
  const text = await res.text()
  const answer = text ? JSON.parse(text) : null
  if (!res.ok) throw new ServerRefusal(res.status, answer?.code ?? 'broken', answer?.message ?? 'The server did not answer.', answer?.fields)
  return answer as T
}

type Extra = { signal?: AbortSignal; /** Sent again unchanged when the same thing is tried again, so it is never done twice. */ key?: string }
export const http = {
  get: <T>(path: string, extra?: Extra) => call<T>('GET', path, undefined, extra),
  post: <T = void>(path: string, body: unknown = {}, extra?: Extra) => call<T>('POST', path, body, extra),
  put: <T = void>(path: string, body: unknown = {}, extra?: Extra) => call<T>('PUT', path, body, extra),
  patch: <T = void>(path: string, body: unknown = {}, extra?: Extra) => call<T>('PATCH', path, body, extra),
  delete: <T = void>(path: string, extra?: Extra) => call<T>('DELETE', path, undefined, extra),
}
