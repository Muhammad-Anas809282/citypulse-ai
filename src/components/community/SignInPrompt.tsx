import { useNavigate, useLocation } from 'react-router'
import { signInDemo } from '@/app/demo'
import { isLive } from '@/lib/mode'
import { useUi } from '@/store/ui'
import { Button, Dialog } from '../ui'

/** Shown when a guest tries to take part. Says what they were doing and keeps their place. */
export function SignInPrompt() {
  const { signInReason, askToSignIn } = useUi()
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const close = () => askToSignIn(null)
  return (
    <Dialog
      open={signInReason !== null}
      onOpenChange={(open) => !open && close()}
      title={`Sign in to ${signInReason ?? 'take part'}`}
      description="Each person counts once, so departments can trust the numbers. You will come back to this page."
      footer={
        <>
          {!isLive && <Button variant="secondary" onClick={() => { close(); signInDemo() }}>Use the demo account</Button>}
          <Button onClick={() => { close(); navigate(`/sign-in?next=${encodeURIComponent(pathname + search)}`) }}>Sign in</Button>
        </>
      }
    />
  )
}
