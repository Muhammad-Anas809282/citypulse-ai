import { MongoClient, type ClientSession, type Collection, type Db } from 'mongodb'
import type { Name, Schema } from './docs'

export interface Database {
  client: MongoClient
  db: Db
  /** A collection, with its documents typed. */
  on: <N extends Name>(name: N) => Collection<Schema[N]>
  /**
   * Runs changes that belong together. All of them happen, or none. `later` keeps what must only happen
   * once they are saved, such as telling people. The work may run twice, so it must change nothing outside the database.
   */
  together: <T>(work: (session: ClientSession, later: (then: () => void | Promise<void>) => void) => Promise<T>) => Promise<T>
  close: () => Promise<void>
}

export async function connect(uri: string, name: string): Promise<Database> {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 20, ignoreUndefined: true })
  await client.connect()
  const db = client.db(name)
  return {
    client,
    db,
    on: (n) => db.collection(n),
    together: async (work) => {
      let after: (() => void | Promise<void>)[] = []
      const result = await client.withSession((session) => session.withTransaction(() => {
        after = []
        return work(session, (then) => void after.push(then))
      }))
      for (const then of after) await then()
      return result
    },
    close: () => client.close(),
  }
}

/** A stored document the way the website knows it. */
export const out = <T extends { _id: string }>({ _id, ...rest }: T): Omit<T, '_id'> & { id: T['_id'] } => ({ id: _id, ...rest })
/** A MongoDB error that says a unique value is taken. */
export const isTaken = (error: unknown) => (error as { code?: number } | null)?.code === 11000
