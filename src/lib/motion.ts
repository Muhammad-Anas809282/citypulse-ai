/**
 * How things move, in one place. CSS uses the same curves through the `ease-*` classes in index.css.
 * Things that arrive slow down. Things already on screen speed up, then slow down.
 */
export const ease = {
  /** Arriving, and answers to a press. */
  out: [0.23, 1, 0.32, 1],
  /** Moving from one place on screen to another. */
  inOut: [0.77, 0, 0.175, 1],
  /** Sheets and drawers. */
  drawer: [0.32, 0.72, 0, 1],
} as const

/** Seconds. Leaving is always quicker than arriving. */
export const time = { leave: 0.14, quick: 0.2, usual: 0.3, slow: 0.45 } as const

/** A marker that slides between choices: tabs, menus, switches. */
export const glide = { type: 'spring', duration: 0.35, bounce: 0.12 } as const

/** The same curve for the browser's own animations. */
export const cssEase = `cubic-bezier(${ease.out.join(', ')})`
