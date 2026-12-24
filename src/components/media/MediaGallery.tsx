import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useState, type KeyboardEvent } from 'react'
import type { MediaAsset } from '@/domain/types'
import { cn } from '@/lib/cn'
import { useReturnFocus } from '@/lib/useReturnFocus'
import { isUpload, MediaImage, UploadedVideo } from './MediaImage'
import { clock, VideoScene } from './VideoScene'

const viewerButton = 'grid size-12 place-items-center rounded-full bg-white/10 text-white transition-[background-color,scale] duration-150 ease-out hover:bg-white/20 active:scale-95 disabled:opacity-30 focus-visible:outline-white'

function MediaViewer({ media, index, onIndexChange, title }: { media: MediaAsset[]; index: number | null; onIndexChange: (index: number | null) => void; title: string }) {
  const focus = useReturnFocus()
  const current = index === null ? undefined : media[index]
  const go = (step: number) => index !== null && media[index + step] && onIndexChange(index + step)
  const onKeyDown = (e: KeyboardEvent) => {
    // The seek bar needs the arrow keys for itself.
    if (e.target instanceof HTMLInputElement) return
    if (e.key === 'ArrowRight') go(1)
    if (e.key === 'ArrowLeft') go(-1)
  }
  return (
    <Dialog.Root open={Boolean(current)} onOpenChange={(open) => !open && onIndexChange(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="layer-overlay fixed inset-0 z-60 bg-[#020708]" />
        <Dialog.Content {...focus} aria-describedby="" onKeyDown={onKeyDown} className="layer-dialog fixed inset-0 z-60 flex flex-col text-white outline-none">
          <div className="flex items-center justify-between gap-4 p-3 pl-5">
            <Dialog.Title className="truncate font-sans text-body font-semibold [font-stretch:100%]">{title}</Dialog.Title>
            <Dialog.Close aria-label="Close" className={viewerButton}><X size={22} aria-hidden /></Dialog.Close>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center gap-3 px-3">
            <button type="button" aria-label="Previous" disabled={!index} onClick={() => go(-1)} className={cn(viewerButton, 'max-sm:hidden', media.length < 2 && 'invisible')}><ChevronLeft size={24} aria-hidden /></button>
            {current && (
              <div className="aspect-8/5 max-h-full w-full max-w-5xl overflow-hidden rounded-lg">
                {current.kind === 'image' ? <MediaImage key={current.id} media={current} whole /> : isUpload(current) ? <UploadedVideo key={current.id} media={current} className="size-full" /> : <VideoScene key={current.id} media={current} className="size-full" />}
              </div>
            )}
            <button type="button" aria-label="Next" disabled={index === null || index >= media.length - 1} onClick={() => go(1)} className={cn(viewerButton, 'max-sm:hidden', media.length < 2 && 'invisible')}><ChevronRight size={24} aria-hidden /></button>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-3 p-5 text-center text-body text-[#b9d3d9]">
            {media.length > 1 && <button type="button" aria-label="Previous" disabled={!index} onClick={() => go(-1)} className={cn(viewerButton, 'sm:hidden')}><ChevronLeft size={22} aria-hidden /></button>}
            <p aria-live="polite">{current?.alt}{current && !isUpload(current) && '. Demo illustration'}{media.length > 1 && index !== null && <span className="tabular">, {index + 1} of {media.length}</span>}</p>
            {media.length > 1 && <button type="button" aria-label="Next" disabled={index === null || index >= media.length - 1} onClick={() => go(1)} className={cn(viewerButton, 'sm:hidden')}><ChevronRight size={22} aria-hidden /></button>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function Tile({ media, onOpen, className }: { media: MediaAsset; onOpen: () => void; className?: string }) {
  return (
    <button type="button" onClick={onOpen} aria-label={`Open ${media.kind}: ${media.alt}`} className={cn('group/tile relative min-h-0 overflow-hidden focus-visible:-outline-offset-4 focus-visible:outline-white', className)}>
      <MediaImage media={media} className="transition-transform duration-500 ease-out group-hover/tile:scale-[1.03]" />
      {!isUpload(media) && media.fixed && <span className="absolute bottom-2 left-2 rounded-sm bg-success px-2 py-0.5 text-caption font-semibold text-surface">After</span>}
      {media.kind === 'video' && (
        <>
          <span className="absolute inset-0 m-auto grid size-13 place-items-center rounded-full bg-[#04181d]/75 text-white"><Play size={22} fill="currentColor" aria-hidden className="translate-x-0.5" /></span>
          <span className="tabular absolute right-2 bottom-2 rounded-sm bg-[#04181d]/80 px-1.5 py-0.5 text-caption font-semibold text-white">{clock(media.duration ?? 0)}</span>
        </>
      )}
    </button>
  )
}

/** One to three photos or videos. A lone video plays in place; everything else opens full screen. */
export function MediaGallery({ media, title, className }: { media: MediaAsset[]; title: string; className?: string }) {
  const [open, setOpen] = useState<number | null>(null)
  const [first, ...rest] = media
  if (!first) return null
  const frame = 'aspect-8/5 overflow-hidden rounded-md'
  return (
    <div className={className}>
      {rest.length === 0 && first.kind === 'video' && isUpload(first) ? (
        <UploadedVideo media={first} className={frame} />
      ) : rest.length === 0 && first.kind === 'video' && !isUpload(first) ? (
        <VideoScene media={first} onExpand={() => setOpen(0)} className={frame} />
      ) : (
        <div className={cn(frame, 'grid gap-1', rest.length === 1 && 'grid-cols-2', rest.length > 1 && 'grid-cols-[2fr_1fr] grid-rows-2')}>
          {media.slice(0, 3).map((m, i) => <Tile key={m.id} media={m} onOpen={() => setOpen(i)} className={cn(i === 0 && rest.length > 1 && 'row-span-2')} />)}
        </div>
      )}
      <MediaViewer media={media} index={open} onIndexChange={setOpen} title={title} />
    </div>
  )
}
