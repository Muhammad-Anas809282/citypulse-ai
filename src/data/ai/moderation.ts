import { privateDetailIn } from '@/domain/community'
import type { FlagReason } from '@/domain/types'
import { insults, offTopicWords } from './lexicon'
import { wordsIn } from './reportReading'

/** Simulated reading of a comment. Null when nothing is wrong with it. It only ever asks a person to look. */
export function readComment(body: string): { reason: FlagReason; words: string[]; confidence: number } | null {
  const rude = wordsIn(body, insults)
  if (rude.length) return { reason: 'insult', words: rude, confidence: Math.min(0.95, 0.78 + rude.length * 0.08) }
  const advert = wordsIn(body, [...offTopicWords, 'best price', 'message me', 'call me'])
  if (advert.length) return { reason: 'selling', words: advert, confidence: Math.min(0.94, 0.58 + advert.length * 0.14) }
  const detail = privateDetailIn(body)
  return detail ? { reason: 'private', words: [detail], confidence: 0.97 } : null
}
