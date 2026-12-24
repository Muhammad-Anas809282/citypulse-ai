import { ImageOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { mediaStorage } from '@/data/mediaStore'
import type { MediaAsset, UploadedMedia } from '@/domain/types'
import { cn } from '@/lib/cn'
import { Skeleton } from '../ui/Feedback'
import { Scene } from './Scene'

export const isUpload = (media: MediaAsset): media is UploadedMedia => media.source === 'upload'

/** One address per file for the whole visit, so the same photo is never read twice. */
const addresses = new Map<string, Promise<string | null>>()
const addressOf = (key: string) => {
  let address = addresses.get(key)
  if (!address) {
    address = mediaStorage.read(key).then((file) => (file ? URL.createObjectURL(file) : null), () => null)
    addresses.set(key, address)
  }
  return address
}

/** Undefined while loading, null when the file is not in this browser. */
function useFile(key: string) {
  const [url, setUrl] = useState<string | null>()
  useEffect(() => {
    let active = true
    void addressOf(key).then((found) => active && setUrl(found))
    return () => {
      active = false
    }
  }, [key])
  return url
}

function Waiting({ missing }: { missing: boolean }) {
  if (!missing) return <Skeleton className="size-full rounded-none" />
  return <span className="grid size-full place-content-center justify-items-center gap-1.5 bg-sunken p-2 text-center text-small text-ink-3"><ImageOff size={20} aria-hidden />This file is not in this browser</span>
}

function UploadedStill({ media, whole, className }: { media: UploadedMedia; whole?: boolean; className?: string }) {
  const url = useFile(media.fileKey)
  if (!url) return <Waiting missing={url === null} />
  const fit = cn('block size-full', whole ? 'object-contain' : 'object-cover', className)
  // A video cover is the clip itself, stopped on an early frame.
  return media.kind === 'video' ? <video src={`${url}#t=0.1`} preload="metadata" muted playsInline aria-label={media.alt} className={fit} /> : <img src={url} alt={media.alt} className={fit} />
}

export function UploadedVideo({ media, className }: { media: UploadedMedia; className?: string }) {
  const url = useFile(media.fileKey)
  return <div className={cn('bg-side', className)}>{url ? <video src={`${url}#t=0.1`} controls preload="metadata" playsInline aria-label={media.alt} className="size-full object-contain" /> : <Waiting missing={url === null} />}</div>
}

/** A still of any media: a drawn demo scene, or a photo someone added. `whole` shows it uncropped. */
export function MediaImage({ media, whole, className }: { media: MediaAsset; whole?: boolean; className?: string }) {
  return isUpload(media) ? <UploadedStill media={media} whole={whole} className={className} /> : <Scene media={media} className={className} />
}
