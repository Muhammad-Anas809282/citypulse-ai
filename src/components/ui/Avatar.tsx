import { cn } from '@/lib/cn'

const sizes = { sm: 'size-7 text-[0.6875rem]', md: 'size-9 text-small', lg: 'size-12 text-body' }

export function Avatar({ name, size = 'md', className }: { name: string; size?: keyof typeof sizes; className?: string }) {
  const initials = name.split(' ').map((part) => part[0]).slice(0, 2).join('')
  return (
    <span aria-hidden className={cn('display-face grid shrink-0 place-items-center rounded-full bg-primary-soft text-primary-ink', sizes[size], className)}>
      {initials}
    </span>
  )
}
