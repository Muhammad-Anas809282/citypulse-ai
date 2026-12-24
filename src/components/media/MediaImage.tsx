import { ImageOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { mediaStorage, type PhotoSize } from '@/data/mediaStore'
import type { MediaAsset, UploadedMedia } from '@/domain/types'
import { cn } from '@/lib/cn'
import { Skeleton } from '../ui/Feedback'
import { Scene } from './Scene'

export const isUpload = (media: MediaAsset): media is UploadedMedia => media.source === 'upload'

/** Undefined while loading, null when the file cannot be had. `lost` says so when its address does not answer. */
function useFile(key: string, size: PhotoSize = 'large') {
  const [found, setFound] = useState<{ of: string; url: string | null }>()
  const of = `${size}:${key}`
  useEffect(() => {
    let active = true
    void mediaStorage.addressOf(key, size).then((url) => active && setFound({ of, url }))
    return () => {
      active = false
    }
  }, [key, size, of])
  return { url: found?.of === of ? found.url : undefined, lost: () => setFound({ of, url: null }) }
}

const gone = import.meta.env.VITE_DATA_MODE === 'live' ? 'This photo is not available' : 'This file is not in this browser'

function Waiting({ missing }: { missing: boolean }) {
  if (!missing) return <Skeleton className="size-full rounded-none" />
  return <span className="grid size-full place-content-center justify-items-center gap-1.5 bg-sunken p-2 text-center text-small text-ink-3"><ImageOff size={20} aria-hidden />{gone}</span>
}

function UploadedStill({ media, whole, size, className }: { media: UploadedMedia; whole?: boolean; size?: PhotoSize; className?: string }) {
  const { url, lost } = useFile(media.fileKey, size)
  if (!url) return <Waiting missing={url === null} />
  const fit = cn('block size-full', whole ? 'object-contain' : 'object-cover', className)
  // A video cover is the clip itself, stopped on an early frame.
  return media.kind === 'video' ? <video src={`${url}#t=0.1`} preload="metadata" muted playsInline aria-label={media.alt} className={fit} /> : <img src={url} alt={media.alt} onError={lost} className={fit} />
}

export function UploadedVideo({ media, className }: { media: UploadedMedia; className?: string }) {
  const { url } = useFile(media.fileKey)
  return <div className={cn('bg-side', className)}>{url ? <video src={`${url}#t=0.1`} controls preload="metadata" playsInline aria-label={media.alt} className="size-full object-contain" /> : <Waiting missing={url === null} />}</div>
}

/** A still of any media: a drawn demo scene, or a photo someone added. `whole` shows it uncropped, and `size="small"` suits a thumbnail. */
export function MediaImage({ media, whole, size, className }: { media: MediaAsset; whole?: boolean; size?: PhotoSize; className?: string }) {
  return isUpload(media) ? <UploadedStill media={media} whole={whole} size={size} className={className} /> : <Scene media={media} className={className} />
}
