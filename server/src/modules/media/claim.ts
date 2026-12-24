import type { ClientSession } from 'mongodb'
import type { MediaAsset } from '@/domain/types'
import type { Deps } from '../../core/deps'
import { refuse } from '../../core/errors'

/**
 * Checks that uploads are ready, unused and the owner's own, and ties them to a report. Always inside
 * `together`: a report that is not saved gives its photos back, and when two reports want one photo at
 * once, the second is made to look again and is refused.
 */
export async function claimMedia(deps: Deps, session: ClientSession, owner: { id: string; kind: 'citizen' | 'staff' }, media: MediaAsset[], reportId: string, max: number): Promise<MediaAsset[]> {
  if (media.length > max) throw refuse.invalid(`Use up to ${max} photos.`)
  const claimed: MediaAsset[] = []
  // One at a time: a transaction cannot run two calls at once.
  for (const [i, item] of media.entries()) {
    // Drawn pictures belong to the demo. A video has no server side yet.
    if (item.source !== 'upload' || item.kind !== 'image' || typeof item.fileKey !== 'string') throw refuse.invalid('Only your own photos can be added.')
    const row = await deps.on('media').findOneAndUpdate(
      { _id: item.fileKey, ownerId: owner.id, ownerKind: owner.kind, state: 'ready', reportId: null },
      { $set: { reportId }, $unset: { expiresAt: '' } },
      { session, returnDocument: 'after' },
    )
    if (!row) throw refuse.conflict('One of the photos is no longer there to use. Remove it and add it again.')
    const { dark, blurry } = item.quality ?? {}
    // Written afresh, so nothing else a browser put in is kept. The words are ours, not the sender's.
    claimed.push({
      id: row._id, source: 'upload', kind: 'image', fileKey: row._id,
      alt: `Photo ${i + 1} added by ${owner.kind === 'citizen' ? 'the person reporting' : 'the department'}`,
      ...(item.quality && { quality: { dark: dark === true, blurry: blurry === true } }),
    })
  }
  return claimed
}
