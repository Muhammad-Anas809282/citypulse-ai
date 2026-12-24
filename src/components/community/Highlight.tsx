const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Marks the searched words inside a result. */
export function Highlight({ text, query }: { text: string; query?: string }) {
  const words = query?.trim().split(/\s+/).filter(Boolean).map(escape)
  if (!words?.length) return text
  return text.split(new RegExp(`(${words.join('|')})`, 'gi')).map((part, i) =>
    i % 2 ? <mark key={i} className="rounded-[3px] bg-primary-soft text-primary-ink">{part}</mark> : part,
  )
}
