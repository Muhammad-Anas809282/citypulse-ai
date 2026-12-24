const apple = /Mac|iPhone|iPad/.test(navigator.userAgent)
/** Ctrl, or Command on Apple keyboards. */
export const modKey = apple ? '⌘' : 'Ctrl'

export interface Shortcut {
  /** Pressed together. Several entries mean any one of them. */
  keys: string[][]
  does: string
}

/** Everything the keyboard can do beyond Tab and Enter. The help window shows this list, so it is the place to add one. */
export const shortcuts: { group: string; items: Shortcut[] }[] = [
  {
    group: 'Everywhere',
    items: [
      { keys: [[modKey, 'K']], does: 'Search reports, people, areas and screens' },
      { keys: [[modKey, '/']], does: 'Show this list' },
      { keys: [['Tab']], does: 'First press after the site opens: skip past the menu' },
      { keys: [['Esc']], does: 'Close what is open' },
    ],
  },
  {
    group: 'Maps',
    items: [
      { keys: [['←'], ['→'], ['↑'], ['↓']], does: 'Move the map, once it is in focus' },
      { keys: [['+'], ['−']], does: 'Zoom' },
      { keys: [['Enter']], does: 'Open the marker in focus' },
      { keys: [['↑'], ['↓'], ['Home'], ['End']], does: 'Change the height of the panel, on its button' },
    ],
  },
  {
    group: 'Guided demo',
    items: [
      { keys: [['Page Down']], does: 'Next step. Presentation clickers send this too' },
      { keys: [[modKey, '.']], does: 'Pause, and go on' },
    ],
  },
  {
    group: 'Choosing and writing',
    items: [
      { keys: [['←'], ['→']], does: 'Next tab, option or photo' },
      { keys: [['Page Up'], ['Page Down']], does: 'Move a slider ten steps' },
      { keys: [[modKey, 'Enter']], does: 'Send a comment' },
    ],
  },
]
