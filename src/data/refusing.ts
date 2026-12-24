/** What a door of a live build answers while nobody has built what stands behind it. */
export class NoServer extends Error {
  constructor(call: string) {
    super(`There is no server yet, so “${call}” cannot be answered.`)
  }
}

/** One question that nobody can answer yet. */
export const refuse = (call: string) => (): Promise<never> => Promise.reject(new NoServer(call))

/** A door that refuses every call, apart from the ones that have nothing to answer. */
export const refusing = <T extends object>(quiet: Partial<T> = {}): T =>
  new Proxy(quiet as T, {
    get: (own, call) => Reflect.get(own, call) ?? refuse(String(call)),
  })
