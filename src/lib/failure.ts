/** A screen's code is a file like any other, and a weak connection can lose it. Each browser says so in its own words. */
const lostFile = /dynamically imported module|importing a module script|failed to fetch|load failed|unable to preload|networkerror/i

export type Failure = 'connection' | 'fault'

/** Whether a screen failed because of the network or because of us. The words and the way out differ. */
export function failureOf(error: unknown, online: boolean): Failure {
  if (!online) return 'connection'
  return error instanceof Error && lostFile.test(`${error.name} ${error.message}`) ? 'connection' : 'fault'
}
