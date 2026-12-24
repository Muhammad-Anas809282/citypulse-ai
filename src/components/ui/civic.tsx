import { Construction, Droplets, Lightbulb, Siren, TrafficCone, Trash2, Waves, Zap, type LucideIcon } from 'lucide-react'
import type { CategoryId } from '@/domain/types'
import { cn } from '@/lib/cn'

export const categoryIcon: Record<CategoryId, LucideIcon> = {
  flooding: Waves,
  water: Droplets,
  road: Construction,
  signal: TrafficCone,
  waste: Trash2,
  electricity: Zap,
  streetlight: Lightbulb,
  safety: Siren,
}

const sizes = { sm: ['size-8', 17], md: ['size-10', 20], lg: ['size-12', 24] } as const

/** Category symbols stay neutral. Colour beside them always means severity. */
export function CategoryIcon({ id, size = 'md', className }: { id: CategoryId; size?: keyof typeof sizes; className?: string }) {
  const Icon = categoryIcon[id]
  const [box, px] = sizes[size]
  return <span className={cn('grid shrink-0 place-items-center rounded-md bg-sunken text-ink-2', box, className)}><Icon size={px} aria-hidden /></span>
}
