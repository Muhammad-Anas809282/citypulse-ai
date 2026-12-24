import type { CommunityEvent, DepartmentId } from '@/domain/types'
import type { Config } from './config'
import type { Database } from './db'

/** Who hears a live event. A person is only ever put in a room by the server. */
export const room = {
  everyone: 'public',
  moderators: 'moderators',
  citizen: (id: string) => `citizen:${id}`,
  department: (id: DepartmentId) => `department:${id}`,
  staff: (id: string) => `staff:${id}`,
  report: (id: string) => `report:${id}`,
}

/** Sends codes. Made by B4. */
export interface Mail { send: (to: string, subject: string, text: string) => Promise<void> }
/** Keeps files. Made by B5. */
export interface Files {
  /** Where a browser may put one file of this size, for five minutes. */
  uploadTo: (key: string, bytes: number, type: string) => Promise<{ url: string; headers: Record<string, string> }>
  read: (key: string) => Promise<Buffer | null>
  write: (key: string, body: Buffer, type: string) => Promise<void>
  remove: (keys: string[]) => Promise<void>
  /** A short-lived address to show a file. */
  showAt: (key: string) => Promise<string>
}

/** Everything a module may use. Nothing imports a connection or a clock of its own, so tests can give their own. */
export interface Deps extends Database {
  config: Config
  now: () => number
  log: (line: Record<string, unknown>) => void
  /** Announces something that is already saved. Call it from `later` when the change was made `together`. */
  publish: (to: string | string[], event: CommunityEvent) => void
  /** Ends every open connection of someone who lost their access. */
  disconnect: (room: string) => void
  mail: Mail
  files: Files
}
