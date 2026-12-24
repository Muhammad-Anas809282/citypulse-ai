/** Addresses inside the department portal. */
export const jobPath = (reportId: string) => `/department/work-orders/${reportId}`
export const queuePath = (reportId?: string) => (reportId ? `/department/queue?report=${reportId}` : '/department/queue')
export const ordersPath = '/department/work-orders'
export const officersPath = (officerId?: string) => (officerId ? `/department/officers?officer=${officerId}` : '/department/officers')
export const jurisdictionPath = (reportId?: string) => (reportId ? `/department/jurisdiction?report=${reportId}` : '/department/jurisdiction')
export const staffSignInPath = (next?: string) => (next ? `/staff/sign-in?next=${encodeURIComponent(next)}` : '/staff/sign-in')
