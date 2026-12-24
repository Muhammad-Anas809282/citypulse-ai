import { EyeOff, UserRoundX } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router'
import { CommunityGate } from '@/components/community/parts'
import { ProfileView } from '@/components/community/ProfileView'
import { Button, Card, EmptyState } from '@/components/ui'
import { useCommunity } from '@/store/community'
import { useViewerId } from '@/store/session'

export default function Person() {
  const { id } = useParams()
  const viewerId = useViewerId()
  const citizen = useCommunity((s) => s.citizens.find((c) => c.id === id))
  if (id && id === viewerId) return <Navigate to="/citizen/profile" replace />
  const back = <Button asChild><Link to="/citizen/feed">Back to the feed</Link></Button>
  return (
    <CommunityGate>
      {!citizen ? (
        <Card><EmptyState heading="h1" icon={UserRoundX} title="We could not find that person" action={back}>They may have closed their account.</EmptyState></Card>
      ) : citizen.hideName ? (
        <Card><EmptyState heading="h1" icon={EyeOff} title="This person keeps their profile private" action={back}>Their reports and comments still count. They appear under their area, not their name.</EmptyState></Card>
      ) : (
        <ProfileView key={citizen.id} citizen={citizen} />
      )}
    </CommunityGate>
  )
}
