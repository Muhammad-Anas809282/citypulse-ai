import { MoveHorizontal } from 'lucide-react'
import { useState } from 'react'
import type { MediaAsset } from '@/domain/types'
import { cn } from '@/lib/cn'
import { MediaImage } from './MediaImage'

const tag = 'pointer-events-none absolute top-2.5 rounded-sm px-2 py-0.5 text-caption font-semibold'

/** Evidence of a repair. Drag across the photo, or use the arrow keys, to compare. */
export function BeforeAfter({ before, after, className }: { before: MediaAsset; after: MediaAsset; className?: string }) {
  const [split, setSplit] = useState(50)
  return (
    <div className={cn('relative isolate aspect-8/5 touch-pan-y overflow-hidden rounded-md has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus', className)}>
      <MediaImage media={after} />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}><MediaImage media={{ ...before, kind: 'image' }} /></div>
      <span className={cn(tag, 'left-2.5 bg-[#04181d]/80 text-white transition-opacity', split < 16 && 'opacity-0')}>Before</span>
      <span className={cn(tag, 'right-2.5 bg-success text-surface transition-opacity', split > 84 && 'opacity-0')}>After</span>
      <span aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white" style={{ left: `${split}%` }}>
        <span className="absolute top-1/2 left-1/2 grid size-10 -translate-1/2 place-items-center rounded-full bg-white text-[#0c2227] shadow-float"><MoveHorizontal size={19} /></span>
      </span>
      <input
        type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))}
        aria-label="Compare before and after" aria-valuetext={`${split}% before, ${100 - split}% after`}
        className="absolute inset-0 size-full cursor-ew-resize opacity-0"
      />
    </div>
  )
}
