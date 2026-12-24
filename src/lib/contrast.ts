/** WCAG 2.2 relative luminance contrast between two 6-digit hex colours. */
function luminance(hex: string): number {
  const channel = (offset: number) => {
    const c = parseInt(hex.slice(offset, offset + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

export interface ContrastPair {
  label: string
  fg: string
  bg: string
  /** 4.5 for text, 3 for control outlines and graphics. */
  min: 4.5 | 3
}

const tone = (name: string, label: string): ContrastPair[] => [
  { label: `${label} badge text`, fg: `--${name}-ink`, bg: `--${name}-soft`, min: 4.5 },
  { label: `${label} icon on surface`, fg: `--${name}`, bg: '--surface', min: 3 },
]

/** Every colour pairing the component library relies on. Checked in CI and shown on the Colour page. */
export const contrastPairs: ContrastPair[] = [
  { label: 'Body text on canvas', fg: '--ink', bg: '--canvas', min: 4.5 },
  { label: 'Pulse on the harbour at night', fg: '--pulse', bg: '--harbour', min: 4.5 },
  { label: 'Body text on surface', fg: '--ink', bg: '--surface', min: 4.5 },
  { label: 'Secondary text on canvas', fg: '--ink-2', bg: '--canvas', min: 4.5 },
  { label: 'Secondary text on hover', fg: '--ink-2', bg: '--hover', min: 4.5 },
  { label: 'Muted text on surface', fg: '--ink-3', bg: '--surface', min: 4.5 },
  { label: 'Muted text on sunken', fg: '--ink-3', bg: '--sunken', min: 4.5 },
  { label: 'Input outline on surface', fg: '--line-strong', bg: '--surface', min: 3 },
  { label: 'Primary button', fg: '--on-primary', bg: '--primary', min: 4.5 },
  { label: 'Primary button, hovered', fg: '--on-primary', bg: '--primary-hover', min: 4.5 },
  { label: 'Link on canvas', fg: '--primary', bg: '--canvas', min: 4.5 },
  { label: 'AI button', fg: '--on-ai', bg: '--ai', min: 4.5 },
  { label: 'AI button, hovered', fg: '--on-ai', bg: '--ai-hover', min: 4.5 },
  { label: 'Danger button', fg: '--on-critical', bg: '--critical', min: 4.5 },
  { label: 'Danger button, hovered', fg: '--on-critical', bg: '--critical-hover', min: 4.5 },
  { label: 'Official update text', fg: '--ink', bg: '--primary-soft', min: 4.5 },
  { label: 'Official update secondary text', fg: '--ink-2', bg: '--primary-soft', min: 4.5 },
  { label: 'Official update time', fg: '--ink-3', bg: '--primary-soft', min: 4.5 },
  { label: 'Sidebar text', fg: '--side-ink', bg: '--side-raised', min: 4.5 },
  { label: 'Sidebar muted text', fg: '--side-ink-2', bg: '--side', min: 4.5 },
  ...tone('primary', 'Primary'),
  ...tone('ai', 'AI'),
  ...tone('low', 'Low severity'),
  ...tone('moderate', 'Moderate severity'),
  ...tone('high', 'High severity'),
  ...tone('critical', 'Critical severity'),
  ...tone('success', 'Success'),
  ...tone('info', 'Info'),
]
