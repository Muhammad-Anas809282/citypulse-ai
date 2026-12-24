import type { Category, Department, Persona, ReportStatus, Role, Severity } from '@/domain/types'

/**
 * Demonstration data. Department names are real Karachi bodies, used only to make the
 * demo believable. CityPulse AI is not affiliated with them, and every person is fictional.
 */
export const departments: Department[] = [
  { id: 'kwsc', name: 'Karachi Water & Sewerage Corporation', shortName: 'KWSC', remit: 'Water supply, sewerage and drains' },
  { id: 'kmc', name: 'Karachi Metropolitan Corporation', shortName: 'KMC', remit: 'Major roads, bridges and streetlights' },
  { id: 'sswmb', name: 'Sindh Solid Waste Management Board', shortName: 'SSWMB', remit: 'Garbage collection and disposal' },
  { id: 'ke', name: 'K-Electric', shortName: 'K-Electric', remit: 'Power supply and exposed wiring' },
  { id: 'traffic', name: 'Karachi Traffic Police', shortName: 'Traffic Police', remit: 'Signals, diversions and congestion' },
  { id: 'commissioner', name: 'Commissioner Karachi Office', shortName: 'Commissioner', remit: 'Public safety and cross-department cases' },
]

export const categories: Category[] = [
  { id: 'flooding', label: 'Flooding and drainage', example: 'Rainwater standing under the KPT underpass', departmentId: 'kwsc' },
  { id: 'water', label: 'Water supply', example: 'Main line leaking on Rashid Minhas Road', departmentId: 'kwsc' },
  { id: 'road', label: 'Road damage', example: 'Open manhole near NIPA Chowrangi', departmentId: 'kmc' },
  { id: 'signal', label: 'Traffic signal', example: 'Signal dark at Shaheen Complex', departmentId: 'traffic' },
  { id: 'waste', label: 'Waste', example: 'Bins overflowing in Lyari, Agra Taj Colony', departmentId: 'sswmb' },
  { id: 'electricity', label: 'Electricity', example: 'Sparking pole wire in Korangi No. 5', departmentId: 'ke' },
  { id: 'streetlight', label: 'Streetlight', example: 'Four lights out along Shahrah-e-Pakistan', departmentId: 'kmc' },
  { id: 'safety', label: 'Public safety', example: 'Loose billboard frame on Shahrah-e-Faisal', departmentId: 'commissioner' },
]

export const areas = [
  'Clifton', 'DHA Phase 6', 'Gulshan-e-Iqbal', 'Gulistan-e-Jauhar', 'Korangi', 'Landhi',
  'Lyari', 'Malir', 'Nazimabad', 'North Karachi', 'Orangi Town', 'PECHS', 'Saddar', 'SITE',
]

export const personas: Record<Role, Persona> = {
  citizen: { id: 'demo-citizen', name: 'Ayesha Siddiqui', role: 'citizen', title: 'Citizen', area: 'Gulshan-e-Iqbal' },
  official: { id: 'demo-official', name: 'Imran Qureshi', role: 'official', title: 'Drainage operations, KWSC', area: 'District East' },
  admin: { id: 'demo-admin', name: 'Sana Baloch', role: 'admin', title: 'Platform administrator', area: 'All districts' },
}

export interface SampleReport {
  id: string
  title: string
  area: string
  category: Category['id']
  severity: Severity
  status: ReportStatus
  reported: string
}

/** A handful of rows used to demonstrate tables and badges. The community dataset lives in ./community.ts. */
export const sampleReports: SampleReport[] = [
  { id: 'KHI-2041', title: 'Knee-deep water at Nagan Chowrangi', area: 'North Karachi', category: 'flooding', severity: 'critical', status: 'in_progress', reported: '18 min ago' },
  { id: 'KHI-2038', title: 'Open manhole outside NIPA', area: 'Gulshan-e-Iqbal', category: 'road', severity: 'high', status: 'assigned', reported: '1 hr ago' },
  { id: 'KHI-2035', title: 'Signal dark at Shaheen Complex', area: 'Saddar', category: 'signal', severity: 'moderate', status: 'under_review', reported: '2 hr ago' },
  { id: 'KHI-2029', title: 'Garbage not lifted for five days', area: 'Lyari', category: 'waste', severity: 'moderate', status: 'resolved', reported: 'Yesterday' },
  { id: 'KHI-2017', title: 'Two streetlights out on Khayaban-e-Ittehad', area: 'DHA Phase 6', category: 'streetlight', severity: 'low', status: 'confirmed', reported: '3 days ago' },
]
