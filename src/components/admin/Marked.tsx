/** Text with the words that made the AI stop picked out in its own colour. */
export function Marked({ text, words }: { text: string; words: string[] }) {
  const terms = words.filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!terms.length) return text
  const parts = text.split(new RegExp(`(${terms.join('|')})`, 'gi'))
  return parts.map((part, i) => (i % 2 ? <mark key={i} className="rounded-sm bg-ai-soft px-0.5 font-semibold text-ai-ink">{part}</mark> : part))
}
