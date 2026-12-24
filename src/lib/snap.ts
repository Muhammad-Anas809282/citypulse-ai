/** Where a sheet comes to rest. */

export type SheetHeight = 'low' | 'half' | 'full'
export const sheetHeights: SheetHeight[] = ['low', 'half', 'full']

/** Pixels a millisecond. Faster than this is a flick, whatever the distance. */
export const FLICK = 0.45

export type Stops = Record<SheetHeight, number>

const REM = 16
/**
 * How far the top of the sheet is from the top of its space, for each height. In a very short space, such as a
 * phone turned sideways, low is just its head, and half gives way to full when the two would nearly touch.
 */
export function stopsIn(space: number): Stops {
  const full = 0.75 * REM
  const low = Math.max(full, space - (space < 22 * REM ? 5.75 : 7.5) * REM)
  const half = space * 0.45
  return { full, low, half: low - half < 4 * REM ? full : half }
}

/** The height a drag ends at. A flick goes one step its own way, otherwise the nearest wins. `speed` is positive downwards. */
export function restAt(y: number, speed: number, stops: Stops): SheetHeight {
  const byDistance = [...sheetHeights].sort((a, b) => Math.abs(stops[a] - y) - Math.abs(stops[b] - y))
  if (Math.abs(speed) < FLICK) return byDistance[0]!
  const ahead = sheetHeights.filter((h) => (speed > 0 ? stops[h] > y : stops[h] < y)).sort((a, b) => Math.abs(stops[a] - y) - Math.abs(stops[b] - y))
  return ahead[0] ?? byDistance[0]!
}

/** One step up or down by key. */
export const stepHeight = (from: SheetHeight, by: 1 | -1): SheetHeight => sheetHeights[Math.min(2, Math.max(0, sheetHeights.indexOf(from) + by))]!
/** What a press on the handle does. */
export const nextHeight = (from: SheetHeight): SheetHeight => sheetHeights[(sheetHeights.indexOf(from) + 1) % 3]!

/** Pulled down far enough, or fast enough, to mean "go away". */
export const isDismissed = (moved: number, speed: number, height: number) => speed > FLICK || moved > Math.min(180, height * 0.35)
