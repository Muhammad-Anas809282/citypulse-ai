import { create } from 'zustand'
import { setStaffAccess } from '@/data/auth'
import { cityData } from '@/data/source'
import type { Official } from '@/domain/operations'
import type { Admin } from '@/domain/platform'
import type { Category, CategoryId, Department, DepartmentId } from '@/domain/types'
import { usePlatform } from './platform'
import { adminIdOf, officialIdOf, useSession } from './session'

interface DirectoryState {
  areas: string[]
  categories: Category[]
  departments: Department[]
  /** Officials who may sign in. */
  officials: Official[]
  /** Everyone who was ever let in, including those whose access was taken away. */
  staff: Official[]
  admins: Admin[]
  status: 'idle' | 'ready' | 'error'
  load: () => Promise<void>
  /** Loads again quietly. A server names staff only to staff, so this also follows signing in. */
  refresh: () => Promise<void>
}

type Base = Pick<DirectoryState, 'areas' | 'categories' | 'departments' | 'officials' | 'admins'>
let base: Base | null = null

/** The city's own lists, with every change administrators have made since. */
function current({ areas, categories, departments, officials, admins }: Base) {
  const { departments: changed, owners, staff: added, revoked } = usePlatform.getState()
  const staff = [...officials, ...added]
  return {
    areas,
    admins,
    categories: categories.map((c) => ({ ...c, departmentId: owners[c.id] ?? c.departmentId })),
    departments: [...departments.map((d) => changed.find((x) => x.id === d.id) ?? d), ...changed.filter((x) => !departments.some((d) => d.id === x.id))],
    staff,
    officials: staff.filter((o) => !revoked.includes(o.id)),
  }
}

const fetchBase = async (): Promise<Base> => {
  const [areas, categories, departments, officials, admins] = await Promise.all([cityData.listAreas(), cityData.listCategories(), cityData.listDepartments(), cityData.listOfficials(), cityData.listAdmins()])
  return { areas, categories, departments, officials, admins }
}

/** Reference data that almost every screen needs: areas, categories, departments and who runs them. */
export const useDirectory = create<DirectoryState>()((set, get) => ({
  areas: [],
  categories: [],
  departments: [],
  officials: [],
  staff: [],
  admins: [],
  status: 'idle',
  load: async () => {
    if (get().status === 'ready') return
    try {
      base = await fetchBase()
      set({ ...current(base), status: 'ready' })
    } catch {
      set({ status: 'error' })
    }
  },
  refresh: async () => {
    const fresh = await fetchBase().catch(() => null)
    if (fresh) {
      base = fresh
      set({ ...current(base), status: 'ready' })
    } else if (get().status !== 'ready') set({ status: 'error' })
  },
}))

usePlatform.subscribe((now, before) => {
  if (now.staff === before.staff && now.revoked === before.revoked && now.departments === before.departments && now.owners === before.owners) return
  setStaffAccess({ added: now.staff, revoked: now.revoked })
  if (base) useDirectory.setState(current(base))
  // Losing access takes effect at once, also for someone at their desk.
  const { officialId } = useSession.getState()
  if (officialId && now.revoked.includes(officialId)) useSession.setState({ officialId: null })
})
setStaffAccess({ added: usePlatform.getState().staff, revoked: usePlatform.getState().revoked })

export const useCategory = (id: CategoryId) => useDirectory((s) => s.categories.find((c) => c.id === id))
export const useDepartment = (id: DepartmentId | string) => useDirectory((s) => s.departments.find((d) => d.id === id))

/** The official who is signed in, or null for everyone else. */
export function useOfficial(): Official | null {
  const id = useSession((s) => officialIdOf(s))
  return useDirectory((s) => s.officials.find((o) => o.id === id) ?? null)
}
export const officialNow = () => useDirectory.getState().officials.find((o) => o.id === officialIdOf(useSession.getState())) ?? null

/** The administrator who is signed in, or null for everyone else. */
export function useAdminPerson(): Admin | null {
  const id = useSession((s) => adminIdOf(s))
  return useDirectory((s) => s.admins.find((a) => a.id === id) ?? null)
}
export const adminNow = () => useDirectory.getState().admins.find((a) => a.id === adminIdOf(useSession.getState())) ?? null
