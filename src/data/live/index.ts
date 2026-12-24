import { refusing } from '../refusing'
import type { CityDataSource } from '../source'
import { admin } from './admin'
import { citizens } from './citizens'
import { desk } from './desk'
import { reading } from './reading'
import { live } from './socket'

/** The city as the server tells it. A call nobody has built yet refuses, and says which one it was. */
export const createLiveCityData = (): CityDataSource =>
  refusing<CityDataSource>({ resumeReview: () => undefined, ...reading, ...citizens, ...desk, ...admin, ...live })
