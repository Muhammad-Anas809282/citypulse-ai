import type { Deps } from '../../core/deps'
import type { ReportDoc } from '../../core/docs'

/** B4. Tells everyone about a report that has just become visible to them. */
export async function publishReport(_deps: Deps, _later: (then: () => void | Promise<void>) => void, _doc: ReportDoc): Promise<void> {
  throw new Error('B4 has not built this yet')
}
