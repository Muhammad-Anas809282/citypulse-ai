import { cn } from '@/lib/cn'

export const isUrdu = (text: string) => /[\u0600-\u06ff]/.test(text)

/** Something a person wrote. Urdu script gets its own typeface, direction and taller lines. */
export function UserText({ children, className }: { children: string; className?: string }) {
  const urdu = isUrdu(children)
  return <p dir="auto" lang={urdu ? 'ur' : undefined} className={cn(className, urdu && 'font-urdu leading-[2.3]')}>{children}</p>
}
