import { LogIn } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { signInDemo } from '@/app/demo'
import type { Citizen } from '@/domain/types'
import { isLive } from '@/lib/mode'
import { useViewer } from '@/store/community'
import { Button, Card, EmptyState } from '../ui'
import { CommunityGate } from './parts'

/** For screens that belong to one person. Guests see what they would get, and how to get it. */
export function AccountOnly({ title, why, path, children }: { title: string; why: string; path: string; children: (viewer: Citizen) => ReactNode }) {
  const viewer = useViewer()
  const navigate = useNavigate()
  return (
    <CommunityGate>
      {viewer ? children(viewer) : (
        <Card>
          <EmptyState
            heading="h1"
            icon={LogIn}
            title={title}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => navigate(`/sign-in?next=${encodeURIComponent(path)}`)}>Sign in or join</Button>
                {!isLive && <Button variant="secondary" onClick={signInDemo}>Continue as Ayesha</Button>}
              </div>
            }
          >
            {why}
          </EmptyState>
        </Card>
      )}
    </CommunityGate>
  )
}
