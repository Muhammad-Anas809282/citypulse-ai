import { Pause, Play } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useHeartbeat } from '@/store/heartbeat'
import { IconButton } from '../ui'

/** Stops the logo on every screen, or lets it go on. Not shown where the device already asks for less motion. */
export function HeartbeatSwitch({ className }: { className?: string }) {
  const { still, setStill } = useHeartbeat()
  const label = still ? 'Let the logo move' : 'Stop the logo moving'
  return <IconButton icon={still ? Play : Pause} label={label} title={label} onClick={() => setStill(!still)} className={cn('motion-reduce:hidden', className)} />
}
