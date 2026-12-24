/** The planner, opened on a saved commute when one is given. */
export const commutePath = (commuteId?: string) => `/citizen/commute${commuteId ? `?commute=${encodeURIComponent(commuteId)}` : ''}`

/** The planner, opened on one thing the City map knows about, ready for someone to plan around it. */
export const aroundPath = (signalId: string) => `/citizen/commute?hazard=${encodeURIComponent(signalId)}`
