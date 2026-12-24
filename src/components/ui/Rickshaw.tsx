import { createLucideIcon } from 'lucide-react'

/** The icon set has no auto rickshaw, and Karachi does not run without one. Drawn to the same grid and stroke. */
export const Rickshaw = createLucideIcon('rickshaw', [
  ['path', { d: 'M3 16V8.5A3.5 3.5 0 0 1 6.500 5H14l4.600 7.200', key: 'hood' }],
  ['path', { d: 'M3 12h9.500V5', key: 'side' }],
  ['path', { d: 'M12.500 12h5.200A3.300 3.300 0 0 1 21 15.300V17h-1.200', key: 'nose' }],
  ['path', { d: 'M8.800 17h6.400', key: 'floor' }],
  ['circle', { cx: '6.500', cy: '17.500', r: '2.300', key: 'back' }],
  ['circle', { cx: '17.500', cy: '17.500', r: '2.300', key: 'front' }],
])
