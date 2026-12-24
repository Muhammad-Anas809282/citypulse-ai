import sharp from 'sharp'
import { refuse } from '../../core/errors'

/** A picture can be tiny as a file and enormous once opened. No phone photo needs more than this. */
const MOST_PIXELS = 40_000_000
const NOT_A_PHOTO = 'That file is not a photo we can use. Add a JPG, PNG or WebP photo.'
const DAMAGED = 'That photo could not be opened. It may be damaged. Try another one.'

/** By its first bytes, never by its name or what was said about it. Only these three ever reach the image library. */
const isPhoto = (b: Buffer) =>
  b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ||
  b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ||
  (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP')

/**
 * A new picture made from the pixels of the old one: upright, at most 1600 px, as JPEG, with a 480 px copy.
 * Nothing hidden in the original, such as the place or the camera, comes across.
 */
export async function redraw(body: Buffer): Promise<{ large: Buffer; small: Buffer; width: number; height: number }> {
  if (!isPhoto(body)) throw refuse.invalid(NOT_A_PHOTO)
  // Only the header is read here, so that a huge picture gets its own answer before anything is opened.
  const size = await sharp(body, { limitInputPixels: false }).metadata().catch(() => { throw refuse.invalid(DAMAGED) })
  if ((size.width ?? 0) * (size.height ?? 0) > MOST_PIXELS) throw refuse.invalid('That photo has too many pixels. Take it again at a smaller size.')
  try {
    const large = await sharp(body, { limitInputPixels: MOST_PIXELS, failOn: 'error' })
      .autoOrient()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 82 })
      .toBuffer({ resolveWithObject: true })
    const small = await sharp(large.data).resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 76 }).toBuffer()
    return { large: large.data, small, width: large.info.width, height: large.info.height }
  } catch {
    throw refuse.invalid(DAMAGED)
  }
}
