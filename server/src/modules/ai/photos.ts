import sharp from 'sharp'
import type { Deps } from '../../core/deps'
import type { MediaDoc } from '../../core/docs'
import { photoKey } from '../media/keys'

/** Large enough to see a missing lid, small enough to be cheap. */
const SIDE = 768

/**
 * Small copies of photos for a model, without anything hidden in the file. Only the ones that `which` finds: whose
 * photos may be read is decided by the caller, never by the key that was sent. One that cannot be read is left out.
 */
export async function copiesOf(deps: Deps, keys: string[], which: Partial<MediaDoc>): Promise<{ key: string; jpeg: Buffer }[]> {
  if (!keys.length) return []
  const rows = await deps.on('media').find({ ...which, _id: { $in: keys }, state: 'ready' }).toArray()
  const found: { key: string; jpeg: Buffer }[] = []
  // One at a time: opening a picture takes a lot of memory on a small server.
  for (const key of keys) {
    if (!rows.some((r) => r._id === key)) continue
    const file = await deps.files.read(photoKey(key, 'large')).catch(() => null)
    const jpeg = file && (await sharp(file).resize(SIDE, SIDE, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer().catch(() => null))
    if (jpeg) found.push({ key, jpeg })
  }
  return found
}
