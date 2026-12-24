import { KARACHI_TIME } from '@/domain/clock'
import { isTaken } from '../../core/db'
import type { Deps } from '../../core/deps'

/**
 * Dollars for a million tokens on the paid tier, thinking included in what comes out.
 * Read at https://ai.google.dev/gemini-api/docs/pricing on 2026-12-25. A model that is not here is never asked,
 * because nobody could say what it costs.
 */
const prices: { model: string; from: string; in: number; out: number }[] = [
  { model: 'gemini-3.5-flash-lite', from: '2026-01-01', in: 0.3, out: 2.5 },
  { model: 'gemini-3.8-flash', from: '2026-01-01', in: 0.75, out: 3.75 },
  { model: 'gemini-3.8-flash', from: '2027-01-01', in: 1.5, out: 7.5 },
]
export interface Price { in: number; out: number }
export const priceOf = (model: string, now: number): Price | null => prices.filter((p) => p.model === model && Date.parse(p.from) <= now).at(-1) ?? null
export const costOf = (price: Price, tokens: { in: number; out: number }) => (tokens.in * price.in + tokens.out * price.out) / 1_000_000

/** The day in Karachi, such as 2026-12-25. */
export const dayOf = (now: number) => new Intl.DateTimeFormat('en-CA', { timeZone: KARACHI_TIME, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
const KEPT = 100 * 86_400_000

/**
 * Sets money aside before a call, as much as the call could cost at worst. The check and the change are one
 * step in the database, so calls that come together can never spend the same dollar. Null when the day has too little left.
 */
export async function setAside(deps: Pick<Deps, 'on' | 'now' | 'config'>, dollars: number): Promise<string | null> {
  const day = dayOf(deps.now())
  const most = deps.config.AI_DAILY_BUDGET - dollars
  if (most < 0) return null
  const take = (upsert: boolean) => deps.on('aiSpend').findOneAndUpdate(
    { _id: day, dollars: { $lte: most } },
    { $inc: { dollars, calls: 1 }, ...(upsert && { $setOnInsert: { expiresAt: new Date(deps.now() + KEPT) } }) },
    { upsert, returnDocument: 'after' },
  )
  try {
    return (await take(true)) && day
  } catch (error) {
    if (!isTaken(error)) throw error
    // The day is there already: either too little is left, or another first call was a moment faster.
    return (await take(false)) && day
  }
}

/** Puts back what a call did not need. */
export const settle = async (deps: Pick<Deps, 'on'>, day: string, aside: number, real: number): Promise<void> =>
  void (await deps.on('aiSpend').updateOne({ _id: day }, { $inc: { dollars: real - aside } }))
