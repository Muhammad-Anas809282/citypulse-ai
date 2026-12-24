import { ServerRefusal } from '../live/http'

const PATIENCE = 30_000

/** An answer that comes in parts, one line of JSON each. Everything else goes through `http`, which waits for the whole of it. */
export async function* streamed<T>(path: string, body: unknown, signal: AbortSignal): AsyncGenerator<T> {
  const res = await fetch(`/api/v1${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-CityPulse': '1', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(PATIENCE)]),
  })
  if (!res.ok || !res.body) {
    const refusal = await res.json().catch(() => null)
    throw new ServerRefusal(res.status, refusal?.code ?? 'broken', refusal?.message ?? 'The server did not answer.', refusal?.fields)
  }
  // A line, and even one letter of Urdu, can arrive in two halves.
  const decoder = new TextDecoder()
  const reader = res.body.getReader()
  let rest = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      rest += decoder.decode(value, { stream: !done })
      const lines = rest.split('\n')
      rest = done ? '' : lines.pop()!
      for (const line of lines) if (line.trim()) yield JSON.parse(line) as T
      if (done) return
    }
  } finally {
    // Whoever has heard enough also ends the connection.
    void reader.cancel().catch(() => undefined)
  }
}
