/** Addresses inside the administration. */
export const casePath = (caseId?: string) => (caseId ? `/admin/moderation?case=${caseId}` : '/admin/moderation')
export const appealPath = (appealId?: string) => (appealId ? `/admin/appeals?appeal=${appealId}` : '/admin/appeals')
export const requestPath = (requestId?: string) => (requestId ? `/admin/verification?request=${requestId}` : '/admin/verification')
export const citizenPath = (citizenId: string) => `/admin/citizens?citizen=${citizenId}`
export const departmentPath = (departmentId: string) => `/admin/departments?department=${departmentId}`
