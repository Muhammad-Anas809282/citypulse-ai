import { useEffect } from 'react'
import { useBlocker } from 'react-router'
import { Button, Dialog } from '../ui'

/** Asks before unsaved work is lost, whether by a link, the Back button or closing the tab. */
export function LeaveGuard({ when }: { when: boolean }) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => when && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (!when) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [when])
  return (
    <Dialog
      open={blocker.state === 'blocked'}
      onOpenChange={(open) => !open && blocker.reset?.()}
      title="Leave without saving?"
      description="Your changes on this page have not been saved."
      footer={<><Button variant="ghost" onClick={() => blocker.reset?.()}>Stay here</Button><Button variant="danger" onClick={() => blocker.proceed?.()}>Leave</Button></>}
    />
  )
}
