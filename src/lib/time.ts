import { useEffect, useState } from 'react'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export function timeAgo(at: number, now: number): string {
  const diff = Math.max(0, now - at)
  if (diff < MINUTE) return 'Just now'
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min ago`
  if (diff < DAY) return `${Math.floor(diff / HOUR)} hr ago`
  const days = Math.floor(diff / DAY)
  if (days === 1) return 'Yesterday'
  if (days < 14) return `${days} days ago`
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** A length of time in its largest useful unit: "40 minutes", "5 hours", "3 days". */
export function duration(ms: number): string {
  const [size, unit] = ms < HOUR ? [MINUTE, 'minute'] : ms < 2 * DAY ? [HOUR, 'hour'] : [DAY, 'day']
  const count = Math.max(1, Math.round(ms / (size as number)))
  return `${count} ${unit}${count === 1 ? '' : 's'}`
}

export const fullTime = (at: number) =>
  new Date(at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** "October 2026", for when somebody joined. */
export const monthOf = (at: number) => new Date(at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })

export const isToday = (at: number, now: number) => new Date(at).toDateString() === new Date(now).toDateString()

/** Current time, refreshed every minute so "5 min ago" stays true on an open screen. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE)
    return () => clearInterval(timer)
  }, [])
  return now
}
