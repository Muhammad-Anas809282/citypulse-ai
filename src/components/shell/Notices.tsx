import { Megaphone, PauseCircle, TriangleAlert, WifiOff, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { isSuspended } from '@/domain/platform'
import { cn } from '@/lib/cn'
import { useNow } from '@/lib/time'
import { useOnline } from '@/lib/useOnline'
import { useViewer } from '@/store/community'
import { usePlatform } from '@/store/platform'
import { toast } from '@/store/toast'

const Strip = ({ icon: Icon, tone, children }: { icon: LucideIcon; tone: string; children: ReactNode }) => (
  <div role="status" className={cn('border-b border-line px-4 py-2.5 sm:px-6', tone)}><p className="mx-auto flex max-w-6xl items-start gap-2.5 text-body"><Icon size={18} aria-hidden className="mt-0.5 shrink-0" /><span className="min-w-0">{children}</span></p></div>
)

/** Says when the connection goes, and when it is back. */
function Connection() {
  const online = useOnline()
  const wasOnline = useRef(online)
  useEffect(() => {
    if (online && !wasOnline.current) toast.success('You are back online')
    wasOnline.current = online
  }, [online])
  return online ? null : <Strip icon={WifiOff} tone="bg-moderate-soft text-moderate-ink"><strong className="font-semibold">You are offline.</strong> What you do is saved on this device. Map pictures, and screens you have not opened yet, need a connection.</Strip>
}

/** Above every screen: the connection, then messages from the administration, one for everybody and one for a paused account. */
export function Notices() {
  const viewer = useViewer()
  const announcement = usePlatform((s) => s.settings.announcement)
  const now = useNow()
  const paused = isSuspended(viewer, now) ? viewer!.suspension! : null
  return (
    <>
      <Connection />
      {announcement && <Strip icon={announcement.tone === 'warning' ? TriangleAlert : Megaphone} tone={announcement.tone === 'warning' ? 'bg-moderate-soft text-moderate-ink' : 'bg-info-soft text-info-ink'}><strong className="font-semibold">{announcement.title}</strong> {announcement.body}</Strip>}
      {paused && <Strip icon={PauseCircle} tone="bg-sunken text-ink-2"><strong className="font-semibold text-ink">Your account is paused{paused.until ? ` until ${new Date(paused.until).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : ''}.</strong> {paused.reason} You can still read everything.</Strip>}
    </>
  )
}
