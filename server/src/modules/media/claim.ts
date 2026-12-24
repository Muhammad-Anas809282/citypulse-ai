import type { ClientSession } from 'mongodb'
import type { MediaAsset } from '@/domain/types'
import type { Deps } from '../../core/deps'

/** B5. Checks that uploads are ready, unused and the owner's own, and ties them to a report. */
export async function claimMedia(_deps: Deps, _session: ClientSession, _owner: { id: string; kind: 'citizen' | 'staff' }, _media: MediaAsset[], _reportId: string, _max: number): Promise<MediaAsset[]> {
  throw new Error('B5 has not built this yet')
}
