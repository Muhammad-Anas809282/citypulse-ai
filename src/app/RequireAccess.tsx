import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import type { NavItem } from '@/config/navigation'
import { can } from '@/domain/access'
import { AccessDenied } from '@/pages/SystemPages'
import { useViewer } from '@/store/community'
import { adminIdOf, officialIdOf, useSession } from '@/store/session'

/** Checks, in order: does the role allow this, has the person chosen how to enter, is set-up finished. */
export function RequireAccess({ item, children }: { item: Pick<NavItem, 'label' | 'requires'>; children: ReactNode }) {
  const { role, accountId, guest } = useSession()
  const officialId = useSession((s) => officialIdOf(s))
  const adminId = useSession((s) => adminIdOf(s))
  const viewer = useViewer()
  const { pathname, search } = useLocation()
  if (!can(role, item.requires)) return <AccessDenied item={item} />
  if (item.requires !== 'design.view' && ((role === 'official' && !officialId) || (role === 'admin' && !adminId))) return <Navigate to={`/staff/sign-in?next=${encodeURIComponent(pathname + search)}`} replace />
  if (role === 'citizen' && item.requires !== 'design.view') {
    const next = `?next=${encodeURIComponent(pathname + search)}`
    if (!accountId && !guest) return <Navigate to={`/sign-in${next}`} replace />
    if (viewer && !viewer.onboarded) return <Navigate to={`/onboarding${next}`} replace />
  }
  return children
}

/** The front door: citizens land on their feed, officials on their desk, administrators on their overview. */
export function Start() {
  const role = useSession((s) => s.role)
  return <Navigate to={role === 'citizen' ? '/citizen/feed' : role === 'official' ? '/department/overview' : '/admin/overview'} replace />
}
