import type { WizardStep } from '@/domain/reporting'

export const wizardPath = (step?: WizardStep) => (step ? `/citizen/report?step=${step}` : '/citizen/report')
export const sentPath = (id: string) => `/citizen/report/sent/${id}`
export const trackPath = (id: string) => `/citizen/reports/${id}`
