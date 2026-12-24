import { CircleAlert, CircleCheck, FlaskConical } from 'lucide-react'
import { useMemo } from 'react'
import { brokenAt } from '@/domain/audit'
import { cn } from '@/lib/cn'
import { isLive } from '@/lib/mode'
import { usePlatform } from '@/store/platform'
import { Card, CardHeader } from '../ui'

type State = 'live' | 'simulated' | 'broken'
export interface Service {
  name: string
  detail: string
  state: State
}

const look: Record<State, { icon: typeof CircleCheck; className: string; label: string }> = {
  live: { icon: CircleCheck, className: 'text-success', label: 'Working' },
  simulated: { icon: FlaskConical, className: 'text-ink-3', label: 'Simulated' },
  broken: { icon: CircleAlert, className: 'text-critical', label: 'Needs attention' },
}

const kilobytes = () => {
  let size = 0
  for (let i = 0; i < localStorage.length; i++) size += (localStorage.getItem(localStorage.key(i)!) ?? '').length
  return Math.round((size * 2) / 1024)
}

/** What runs, and what only pretends to in the demo. Nothing here claims more than is true. */
export function useServices(): Service[] {
  const { audit, reports } = { audit: usePlatform((s) => s.audit), reports: usePlatform((s) => s.settings.newReports) }
  return useMemo(() => {
    const broken = brokenAt(audit)
    return [
      { name: 'Audit log', detail: broken ? `An entry was changed: ${broken.action}` : `${audit.length} sealed entries, none changed`, state: broken ? 'broken' : 'live' },
      { name: 'New reports', detail: reports ? 'Citizens can send them' : 'Switched off in Settings', state: reports ? 'live' : 'broken' },
      { name: 'Street map', detail: 'OpenStreetMap public tiles', state: 'live' },
      { name: 'Storage', detail: `${kilobytes()} KB in this browser, in place of MongoDB`, state: 'simulated' },
      { name: 'AI', detail: 'Rules in this browser, in place of Gemini', state: 'simulated' },
      { name: 'Live updates', detail: 'Timers, in place of Socket.IO', state: 'simulated' },
      { name: 'Sign-in codes', detail: 'Shown on screen, never sent', state: 'simulated' },
    ]
  }, [audit, reports])
}

export function ServiceList({ services }: { services: Service[] }) {
  return (
    <ul className="divide-y divide-line">
      {services.map((s) => {
        const { icon: Icon, className, label } = look[s.state]
        return (
          <li key={s.name} className="flex items-start gap-3 py-2.5 last:pb-0">
            <Icon size={18} aria-hidden className={cn('mt-0.5 shrink-0', className)} />
            <span className="min-w-0 flex-1"><span className="block text-body leading-snug font-semibold">{s.name}</span><span className="block text-small text-ink-2">{s.detail}</span></span>
            <span className="shrink-0 text-small text-ink-3">{label}</span>
          </li>
        )
      })}
    </ul>
  )
}

export function Health() {
  const services = useServices()
  if (isLive) return null
  return <Card><CardHeader title="Platform health" className="mb-1" /><ServiceList services={services.slice(0, 5)} /></Card>
}
