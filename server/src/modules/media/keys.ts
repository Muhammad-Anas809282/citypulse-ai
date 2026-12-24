import type { MediaDoc } from '../../core/docs'

/**
 * Where the files of one upload are. Every name comes from the server's own id, so the row is all that is
 * needed to find them. What a browser sends goes to `raw/`, which is never shown: an upload address can
 * never write over a photo that was already checked.
 */
export const rawKey = (id: string) => `raw/${id}`
export const photoKey = (id: string, size: 'small' | 'large') => `photos/${id}${size === 'small' ? '-s' : ''}.jpg`
export const keysOf = (id: string) => [rawKey(id), photoKey(id, 'large'), photoKey(id, 'small')]

/** A row as it is kept here. `raw` says that something may still lie at the upload address. */
export type Upload = MediaDoc & { raw?: true }
