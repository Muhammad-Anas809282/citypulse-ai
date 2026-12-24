import { createJSONStorage, type StateStorage } from 'zustand/middleware'
import type { Role } from '@/domain/types'

/** Where the stores keep things, and what they say when the server refuses. The demo's answers never change. */

const nowhere: StateStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }

/**
 * For a store that holds what the server knows. The demo keeps it in localStorage, because it has no server.
 * A live build keeps it only while the page is open: this may be a shared computer.
 */
export const serverSide = import.meta.env.VITE_DATA_MODE === 'live' ? { storage: createJSONStorage<any>(() => nowhere) } : {}

/** The server's own words for a refusal. They were written for whoever reads them. A lost connection has none. */
export function reasonOf(error: unknown, otherwise: string): string {
  const { status, message } = (error ?? {}) as { status?: unknown; message?: unknown }
  return import.meta.env.VITE_DATA_MODE === 'live' && typeof status === 'number' && typeof message === 'string' ? message : otherwise
}

/** Who a live build has here, so nobody asks for what only somebody else may read. Set by `live.ts`. */
export const here = { as: 'guest' as 'guest' | Role }

/** What a live build does when the server no longer knows who is here. Set by `live.ts`, which reads every store. */
export const whenLost = { run: (): void => undefined }
/** For every refusal, so a session that ended shows on the screen too. */
export const noteLoss = (error: unknown) => {
  if (import.meta.env.VITE_DATA_MODE === 'live' && (error as { status?: unknown } | null)?.status === 401) whenLost.run()
}
