/**
 * What the AI says beside the work on screen. An answer may be here already, or still be on its way: read it
 * with `useReading`. The simulated AI answers at once, so nothing on screen waits for it. A real one keeps
 * its answers, because screens ask again whenever something they show has changed.
 *
 * Each question has a file of its own, so a screen downloads only the one it asks.
 */
export type Answer<T> = T | Promise<T>
