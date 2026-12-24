/** Only ever return to a path inside this app, never to another site. */
export const safeNext = (next: string | null, fallback = '/citizen/feed') => (next && /^\/(?![/\\])/.test(next) ? next : fallback)
