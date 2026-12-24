/** The drawing of the mark, shared by the logo, its animations, the SVG downloads and the loading screen. No React here. */
export const markBox = '5 5 41 38'
export const markPaths = {
  ring: 'M34.6 13.4A15 15 0 1 0 34.6 34.6',
  pulse: 'M15 24h4.2l3.3-6.6 4.6 13L30 24h4.2',
  dot: { cx: 41.4, cy: 24, r: 3.3 },
}

/** Colours on dark surfaces, whatever the theme. */
export const onDark = { pulse: '#6fd0e3', dot: '#f0529c' }
