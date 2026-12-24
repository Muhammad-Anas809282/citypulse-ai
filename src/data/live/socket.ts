import type { CityDataSource } from '../source'

/** B4. Live events from the server. */
export const live: Pick<CityDataSource, 'subscribe'> = { subscribe: () => () => undefined }
