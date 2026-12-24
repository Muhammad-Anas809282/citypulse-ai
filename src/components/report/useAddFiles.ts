import { useState } from 'react'
import { mediaStorage } from '@/data/mediaStore'
import { MEDIA_MAX } from '@/domain/reporting'
import type { MediaAsset } from '@/domain/types'
import { FileProblem, preparePhoto, prepareVideo } from '@/lib/photo'
import { useDraft } from '@/store/draft'

async function toMedia(file: File, number: number, by: string): Promise<MediaAsset> {
  const base = { id: crypto.randomUUID(), source: 'upload' as const }
  if (file.type.startsWith('video/')) {
    const { blob, duration } = await prepareVideo(file)
    return { ...base, kind: 'video', duration, fileKey: await mediaStorage.save(blob), alt: `Video ${number} added by ${by}` }
  }
  const { blob, quality } = await preparePhoto(file)
  return { ...base, kind: 'image', quality, fileKey: await mediaStorage.save(blob), alt: `Photo ${number} added by ${by}` }
}

interface Target {
  /** How many are there already, read when files arrive. */
  count: () => number
  max: number
  add: (media: MediaAsset) => void
  /** Finishes "Photo 1 added by ...". */
  by: string
  tooMany: string
}

/** Checks, shrinks and stores chosen files. Good files are kept even when another one fails. */
export function useFiles({ count, max, add: keep, by, tooMany }: Target) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const add = async (files: File[]) => {
    const before = count()
    const room = max - before
    if (!files.length || busy) return
    setBusy(true)
    setProblem(files.length > room ? tooMany : undefined)
    for (const [i, file] of files.slice(0, room).entries()) {
      try {
        keep(await toMedia(file, before + i + 1, by))
      } catch (error) {
        setProblem(error instanceof FileProblem ? error.message : `“${file.name}” could not be saved in this browser. Try again, or carry on without it.`)
      }
    }
    setBusy(false)
  }
  return { add, busy, problem }
}

/** Files for the report being written. */
export const useAddFiles = () =>
  useFiles({
    count: () => useDraft.getState().media.length,
    max: MEDIA_MAX,
    add: (media) => useDraft.getState().addMedia([media]),
    by: 'the person reporting',
    tooMany: `A report holds up to ${MEDIA_MAX} photos or videos, so the extra ones were left out.`,
  })
