import type { Config } from '../core/config'
import type { Files } from '../core/deps'

const none = async (): Promise<never> => { throw new Error('No file storage is set up') }
/** B5. Keeps photos: Cloudflare R2, or a folder while developing. */
export const createFiles = (_config: Config): Files => ({ uploadTo: none, read: none, write: none, remove: none, showAt: none })
