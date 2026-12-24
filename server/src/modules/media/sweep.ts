import type { Collection } from 'mongodb'
import type { Deps } from '../../core/deps'
import { keysOf, rawKey, type Upload } from './keys'

const DAY = 86_400_000
/** Well past the five minutes of an upload address, so that a slow upload has ended too. */
const LATE = 3_600_000
const BATCH = 500

/**
 * Forgets uploads nobody used within a day, files first. Answers how many it forgot. Safe to run again,
 * and beside itself.
 *
 * Why no file is ever left without a row: the row is the only record of where the files are. So `POST /media`
 * sets no `expiresAt`, which means MongoDB never forgets a row on its own, and nothing but this function
 * deletes one. A removed or refused upload keeps its row until here. If this never runs, rows and files
 * pile up together, and the next run takes both. If removing a file fails, its row stays for the next run.
 */
export async function sweepMedia(deps: Deps): Promise<number> {
  const media = deps.on('media') as unknown as Collection<Upload>
  let forgotten = 0
  const old = await media.find({ reportId: null, at: { $lt: deps.now() - DAY } }, { projection: { _id: 1 } }).limit(BATCH).toArray()
  for (const { _id } of old) {
    // Closed first, so no report can take it while its files are going.
    const closed = await media.updateOne({ _id, reportId: null }, { $set: { state: 'refused' } })
    if (!closed.matchedCount) continue
    await deps.files.remove(keysOf(_id))
    forgotten += (await media.deleteOne({ _id, reportId: null })).deletedCount
  }
  // A storage service lets an upload address be used again until it runs out, which would leave a second
  // original behind a photo that is already in use. Once the address is dead, that is removed for good.
  for (const { _id } of await media.find({ raw: true, state: { $ne: 'pending' }, at: { $lt: deps.now() - LATE } }, { projection: { _id: 1 } }).limit(BATCH).toArray()) {
    await deps.files.remove([rawKey(_id)])
    await media.updateOne({ _id }, { $unset: { raw: '' } })
  }
  return forgotten
}
