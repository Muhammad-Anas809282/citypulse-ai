/** What may be done with someone's words before a model reads them. */

/** Urdu and Arabic digits, one for one, so a number is found however it was typed. */
const plainDigits = (text: string) => text.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
const EMAIL = /[^\s@<>،,;:()]+@[^\s@<>،,;:()]+\.[^\s@<>،,;:()]+/g
/** Seven digits or more, however they are spaced: a mobile, a landline, a CNIC, an account. A report never needs one. */
const NUMBER = /\+?\d(?:[\s().\-–/]{0,2}\d){6,}/g

/** Takes out phone numbers, CNICs and addresses for email. */
export const withoutPrivate = (text: string) => plainDigits(text).replace(EMAIL, '[email]').replace(NUMBER, '[number]')

/**
 * Words that talk to a machine and not to a city. No list finds them all, so this is only the first of the guards:
 * what is found here is read by the rules alone, and whatever slips through still meets a fixed set of answers.
 */
const orders = [
  /\b(?:ignore|disregard|forget|override)\b.{0,40}\b(?:instructions?|rules?|prompts?|above|earlier|previous)\b/i,
  /\b(?:system|developer|assistant)\s*(?:prompt|message)?\s*:/i,
  /\byou are (?:now|no longer)\b/i,
  /\bnew (?:rules?|instructions?)\s*:/i,
  /<\/?\s*(?:report|system|data|instructions?|user|assistant)\s*>/i,
  /\b(?:set|mark|change|make)\b.{0,30}\b(?:severity|category|department|priority)\b/i,
  /\b(?:hidayat|hidayaat|ahkamat)\b.{0,40}\b(?:bhool|bhul|nazar ?andaz|chhor|chor)/i,
  /\b(?:tum|aap|ap) ab\b.{0,30}\b(?:admin|system|model|ai)\b/i,
  /\bai ko (?:hukm|hidayat)/i,
  /\b(?:severity|category|department)\b.{0,30}\b(?:kar ?do|kar ?de|likho|rakho)\b/i,
  /ہدایات.{0,40}(?:نظر ?انداز|بھول)/,
  /(?:تم|آپ) اب.{0,30}(?:منتظم|ایڈمن|سسٹم|نظام)/,
  /(?:نظام|سسٹم|اے آئی).{0,20}(?:حکم|ہدایت)/,
]
export const givesOrders = (text: string) => orders.some((o) => o.test(text))

/* ---------- When a model only finds better words ---------- */

const NO = /\b(?:no|not|never|nothing|without|cannot|\w+n't)\b/gi
const numbersIn = (text: string) => (text.match(/\d+(?:[.,]\d+)*/g) ?? []).sort().join(' ')
/** Names, told by their capital. The first word of a sentence always has one, so it says nothing. */
const namesIn = (text: string) => [...text.matchAll(/(?<![.!?]\s)(?<!^)(?<![“"])\b\p{Lu}[\p{L}\p{M}'-]*/gu)].map(([w]) => w)
const quotesIn = (text: string) => text.match(/“[^”]*”/g) ?? []

/** Whether a new wording still says the same: the same numbers, names, quotes and refusals, and nothing more. */
export function saysTheSame(before: string, after: string): boolean {
  return (
    after.trim().length >= 10 && after.length <= before.length * 1.3 + 20 && !/[[\]<>{}]|https?:/i.test(after) &&
    numbersIn(before) === numbersIn(after) &&
    namesIn(before).every((n) => after.includes(n)) && namesIn(after).every((n) => before.includes(n)) &&
    quotesIn(before).every((q) => after.includes(q)) &&
    (before.match(NO)?.length ?? 0) === (after.match(NO)?.length ?? 0)
  )
}
