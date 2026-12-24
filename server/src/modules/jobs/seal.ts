import { brokenAt } from '../../core/audit'
import type { Deps } from '../../core/deps'

/** Says loudly when the audit log no longer holds together. */
export async function checkAudit(deps: Deps): Promise<void> {
  if (await brokenAt(deps) === null) return
  // Asked again, because an entry written while the first look ran can seem to be a missing one.
  const number = await brokenAt(deps)
  if (number !== null) deps.log({ level: 'error', job: 'audit', message: 'THE AUDIT LOG IS BROKEN: an entry was changed, added or removed', number })
}

/** Puts the newest seal in the host's log, so a copy exists outside the database to check it against. */
export async function keepSeal(deps: Deps): Promise<void> {
  const last = await deps.on('auditLog').findOne({}, { sort: { number: -1 }, projection: { number: 1, seal: 1 } })
  if (last) deps.log({ level: 'info', job: 'audit', message: 'Newest audit seal', number: last.number, seal: last.seal })
}
