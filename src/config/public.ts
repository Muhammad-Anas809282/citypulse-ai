/** The public site: its addresses and its words. Screens only lay them out. */

/** Where someone who is already inside the platform lands: their feed, desk or overview. */
export const homePath = '/home'
export const aboutPath = '/about'
export const demoPath = '/demo'

export type SectionId = 'how' | 'map' | 'commute' | 'citizens' | 'departments' | 'questions'

export const siteNav: { id: SectionId; label: string }[] = [
  { id: 'how', label: 'How it works' },
  { id: 'map', label: 'City map' },
  { id: 'commute', label: 'Smart commute' },
  { id: 'citizens', label: 'For citizens' },
  { id: 'departments', label: 'For departments' },
  { id: 'questions', label: 'Questions' },
]
