import { useEffect, useState } from 'react'
import { pushState, turnOffPush, turnOnPush, type PushState } from '@/lib/push'
import { toast } from '@/store/toast'
import { Switch } from '../ui'

const details: Record<Exclude<PushState, 'unavailable'>, string> = {
  on: 'This browser shows them, also while the site is closed',
  off: 'Also while the site is closed. Your browser will ask first',
  blocked: 'Your browser blocks them. Allow notifications for this site in its settings',
}

/** Live builds only. Nothing shows when this browser or the server cannot push, because it could not keep the promise. */
export default function PushSwitch() {
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let here = true
    pushState().then((s) => here && setState(s), () => here && setState('unavailable'))
    return () => { here = false }
  }, [])
  if (!state || state === 'unavailable') return null
  const change = async (on: boolean) => {
    setBusy(true)
    try {
      if (on) {
        const result = await turnOnPush()
        if (result === 'unavailable') toast.error('This browser could not be reached', 'Alerts still arrive under Notifications.')
      } else await turnOffPush()
    } catch {
      toast.error(on ? 'Alerts are not on' : 'The server could not be told', on ? 'This browser or its alert service said no. They still arrive under Notifications.' : 'This browser shows no more alerts either way.')
    }
    setState(await pushState().catch(() => (on ? 'off' : state)))
    setBusy(false)
  }
  return <Switch label="Show alerts on this device" detail={details[state]} checked={state === 'on'} disabled={busy || state === 'blocked'} onCheckedChange={(on) => void change(on)} />
}
