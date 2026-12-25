import { Maximize2, Pause, Play } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { DrawnMedia } from '@/domain/types'
import { cn } from '@/lib/cn'
import { Scene } from './Scene'

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

const control = 'grid size-10 pointer-coarse:size-11 shrink-0 place-items-center rounded-md text-white transition-[background-color,scale] duration-150 ease-out hover:bg-white/15 active:scale-95 focus-visible:outline-white'

/** Plays, pauses and scrubs a drawn scene by driving the SVG's own timeline. Never starts by itself. */
export function VideoScene({ media, onExpand, className }: { media: DrawnMedia; onExpand?: () => void; className?: string }) {
  const duration = media.duration ?? 12
  const svg = useRef<SVGSVGElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)

  useLayoutEffect(() => {
    svg.current?.pauseAnimations()
    svg.current?.setCurrentTime(0)
  }, [])

  useEffect(() => {
    const el = svg.current
    if (!playing || !el) return
    el.unpauseAnimations()
    let frame = requestAnimationFrame(function tick() {
      const now = el.getCurrentTime()
      if (now >= duration) {
        setPlaying(false)
        setTime(duration)
        return
      }
      setTime(now)
      frame = requestAnimationFrame(tick)
    })
    return () => {
      cancelAnimationFrame(frame)
      el.pauseAnimations()
    }
  }, [playing, duration])

  const seek = (to: number) => {
    svg.current?.setCurrentTime(to)
    setTime(to)
  }
  const toggle = () => {
    if (!playing && time >= duration) seek(0)
    setPlaying((p) => !p)
  }

  return (
    <div className={cn('group/video relative overflow-hidden', className)}>
      <Scene ref={svg} media={media} live />
      <button type="button" onClick={toggle} aria-label={playing ? 'Pause video' : `Play video: ${media.alt}`} className="absolute inset-0 grid place-items-center focus-visible:-outline-offset-4 focus-visible:outline-white">
        <span className={cn('grid size-16 place-items-center rounded-full bg-[#04181d]/75 text-white transition-[opacity,scale] duration-200 ease-out group-hover/video:scale-105', playing && 'scale-90 opacity-0')}>
          <Play size={28} fill="currentColor" aria-hidden className="translate-x-0.5" />
        </span>
      </button>
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-linear-to-t from-[#04181d]/90 to-transparent px-2 pt-8 pb-1.5 text-white">
        <button type="button" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'} className={control}>{playing ? <Pause size={19} fill="currentColor" aria-hidden /> : <Play size={19} fill="currentColor" aria-hidden />}</button>
        <input
          type="range" min={0} max={duration} step={0.1} value={time} aria-label="Seek" aria-valuetext={`${clock(time)} of ${clock(duration)}`}
          onChange={(e) => seek(Number(e.target.value))}
          className="h-6 min-w-0 flex-1 cursor-pointer accent-[#6fd0e3] focus-visible:outline-white"
        />
        <span className="tabular px-1.5 text-small">{clock(time)} / {clock(duration)}</span>
        {onExpand && <button type="button" onClick={() => { setPlaying(false); onExpand() }} aria-label="Open full screen" className={control}><Maximize2 size={18} aria-hidden /></button>}
      </div>
    </div>
  )
}
