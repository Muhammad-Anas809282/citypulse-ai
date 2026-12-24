/** Small seeded generator (mulberry32). The same seed always draws the same street. */
export function seeded(seed: number) {
  let a = seed * 0x9e3779b1
  const next = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return { next, range: (min: number, max: number) => min + next() * (max - min), pick: <T,>(items: readonly T[]) => items[Math.floor(next() * items.length)]! }
}
