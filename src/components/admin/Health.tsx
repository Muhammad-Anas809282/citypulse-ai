import { CircleAlert, CircleCheck, CircleMinus, FlaskConical } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { cityData } from '@/data/source'
import { brokenAt } from '@/domain/audit'
import type { PlatformHealth } from '@/domain/platform'
import { cn } from '@/lib/cn'
import { isLive } from '@/lib/mode'
import { usePlatform } from '@/store/platform'
import { Button, Card, CardHeader, Skeleton } from '../ui'

type State = 'live' | 'simulated' | 'off' | 'broken'
export interface Service {
  name: string
  detail: string
  state: State
}

const look: Record<State, { icon: typeof CircleCheck; className: string; label: string }> = {
  live: { icon: CircleCheck, className: 'text-success', label: 'Working' },
  simulated: { icon: FlaskConical, className: 'text-ink-3', label: 'Simulated' },
  off: { icon: CircleMinus, className: 'text-ink-3', label: 'Off' },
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

const dollars = (n: number) => `$${n.toFixed(2)}`

/** The server's own account of itself, in words. */
export function servicesOf({ database, entries, ai, mail, photos, push }: PlatformHealth, newReports: boolean): Service[] {
  const spent = ai.spent >= ai.budget
  return [
    { name: 'Database', detail: database.ok ? `Answers in ${database.ms} ms` : 'It does not answer', state: database.ok ? 'live' : 'broken' },
    { name: 'New reports', detail: newReports ? 'Citizens can send them' : 'Switched off in Settings', state: newReports ? 'live' : 'broken' },
    { name: 'AI', detail: !ai.model ? 'Gemini is off, so word rules read the reports' : spent ? 'Today’s money is spent. Word rules answer until midnight' : `Gemini, ${dollars(ai.spent)} of ${dollars(ai.budget)} spent today`, state: ai.model ? 'live' : 'off' },
    { name: 'Sign-in codes', detail: { sent: 'Sent by email', screen: 'Shown on screen, for testing only', none: 'No email service is set, so nobody can get one' }[mail], state: mail === 'sent' ? 'live' : mail === 'screen' ? 'off' : 'broken' },
    { name: 'Photos', detail: photos === 'cloud' ? 'Kept in cloud storage' : 'Kept on the server’s own disk, for testing only', state: photos === 'cloud' ? 'live' : 'off' },
    { name: 'Alerts to phones', detail: push ? 'Sent to browsers that asked for them' : 'Not set up on the server', state: push ? 'live' : 'off' },
    { name: 'Audit log', detail: `${entries} sealed entries. Check the seals on the audit screen`, state: 'live' },
  ]
}

/** Live builds only. */
function ServerHealth() {
  const newReports = usePlatform((s) => s.settings.newReports)
  const [health, setHealth] = useState<PlatformHealth | 'error' | null>(null)
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    let here = true
    cityData.loadHealth().then((got) => here && setHealth(got), () => here && setHealth('error'))
    return () => { here = false }
  }, [turn])
  return (
    <Card>
      <CardHeader title="Platform health" className="mb-1" />
      {health === null ? <Skeleton className="mt-3 h-72" /> : health === 'error' ? <div className="grid justify-items-start gap-3 pt-2"><p className="text-body text-ink-2">The server did not say how it is.</p><Button size="sm" variant="secondary" onClick={() => { setHealth(null); setTurn((n) => n + 1) }}>Ask again</Button></div> : <ServiceList services={servicesOf(health, newReports)} />}
    </Card>
  )
}

export const Health = () => (isLive ? <ServerHealth /> : <DemoHealth />)

function DemoHealth() {
  const services = useServices()
  return <Card><CardHeader title="Platform health" className="mb-1" /><ServiceList services={services.slice(0, 5)} /></Card>
}
