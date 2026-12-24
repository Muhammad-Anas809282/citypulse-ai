export const CURRENT_PHASE = 10

export const phases = [
  { id: 1, name: 'Brand and design system' },
  { id: 2, name: 'Citizen social network' },
  { id: 3, name: 'AI reporting' },
  { id: 4, name: 'City explorer and map' },
  { id: 5, name: 'Smart commute' },
  { id: 6, name: 'Department portal' },
  { id: 7, name: 'Super admin and AI intelligence' },
  { id: 8, name: 'Public landing page' },
  { id: 9, name: 'Responsive and UX polish' },
  { id: 10, name: 'Demo mode and integration' },
] as const

export const phaseName = (id: number) => phases.find((p) => p.id === id)?.name ?? ''
