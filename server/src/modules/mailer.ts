import type { Config } from '../core/config'
import type { Mail } from '../core/deps'

/** B4. Sends codes by email. */
export const createMail = (_config: Config): Mail => ({ send: async () => { throw new Error('No mail service is set up') } })
