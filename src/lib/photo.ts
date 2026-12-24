import type { PhotoQuality } from '@/domain/types'

export const PHOTO_LIMIT_MB = 15
export const VIDEO_LIMIT_MB = 40
export const VIDEO_LIMIT_SECONDS = 60
const LONGEST_SIDE = 1600

/** A problem the person can fix. The message is shown as written. */
export class FileProblem extends Error {}

const megabytes = (file: Blob) => file.size / 1_048_576

/**
 * Average brightness and edge strength of a small copy. Real measurements, made on the device,
 * so advice about a dark or blurred photo never depends on a model.
 */
export function measure(pixels: Uint8ClampedArray, width: number, height: number): PhotoQuality {
  const grey = new Float32Array(width * height)
  let sum = 0
  for (let i = 0; i < grey.length; i++) {
    grey[i] = 0.299 * pixels[i * 4]! + 0.587 * pixels[i * 4 + 1]! + 0.114 * pixels[i * 4 + 2]!
    sum += grey[i]!
  }
  let edges = 0
  let edgesSquared = 0
  let count = 0
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      const v = 4 * grey[i]! - grey[i - 1]! - grey[i + 1]! - grey[i - width]! - grey[i + width]!
      edges += v
      edgesSquared += v * v
      count++
    }
  }
  const variance = edgesSquared / count - (edges / count) ** 2
  const dark = sum / grey.length < 48
  // A dark photo has little detail to measure, so only a lit one can be called blurred.
  return { dark, blurry: !dark && variance < 60 }
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new FileProblem('This browser could not open the photo.')
  return { canvas, context }
}

/** Shrinks a photo and redraws it, which also strips the location and camera details hidden inside. */
export async function preparePhoto(file: File): Promise<{ blob: Blob; quality: PhotoQuality }> {
  if (megabytes(file) > PHOTO_LIMIT_MB) throw new FileProblem(`“${file.name}” is over ${PHOTO_LIMIT_MB} MB. Choose a smaller photo.`)
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new FileProblem(`“${file.name}” could not be opened. Use a JPG, PNG or WebP photo.`)
  })
  const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height))
  const { canvas, context } = canvasOf(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale))
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

  const small = Math.min(1, 256 / Math.max(canvas.width, canvas.height))
  const probe = canvasOf(Math.max(3, Math.round(canvas.width * small)), Math.max(3, Math.round(canvas.height * small)))
  probe.context.drawImage(bitmap, 0, 0, probe.canvas.width, probe.canvas.height)
  bitmap.close()
  const quality = measure(probe.context.getImageData(0, 0, probe.canvas.width, probe.canvas.height).data, probe.canvas.width, probe.canvas.height)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
  if (!blob) throw new FileProblem(`“${file.name}” could not be prepared. Try another photo.`)
  return { blob, quality }
}

export async function prepareVideo(file: File): Promise<{ blob: Blob; duration: number }> {
  if (megabytes(file) > VIDEO_LIMIT_MB) throw new FileProblem(`“${file.name}” is over ${VIDEO_LIMIT_MB} MB. Record a shorter clip.`)
  const url = URL.createObjectURL(file)
  try {
    const duration = await new Promise<number>((resolve, reject) => {
      const video = document.createElement('video')
      video.preload = 'metadata'
      video.onloadedmetadata = () => {
        // Recordings made in the browser report no length until they are played to the end.
        if (Number.isFinite(video.duration)) return resolve(video.duration)
        video.ontimeupdate = () => Number.isFinite(video.duration) && resolve(video.duration)
        video.currentTime = 1e7
      }
      video.onerror = () => reject(new FileProblem(`“${file.name}” does not play in this browser. Use an MP4 or WebM video.`))
      video.src = url
    })
    if (duration > VIDEO_LIMIT_SECONDS + 1) throw new FileProblem(`“${file.name}” is longer than ${VIDEO_LIMIT_SECONDS} seconds. Record a shorter clip.`)
    return { blob: file, duration }
  } finally {
    URL.revokeObjectURL(url)
  }
}
