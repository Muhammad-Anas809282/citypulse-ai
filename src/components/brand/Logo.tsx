import type { CSSProperties } from 'react'
import { cn } from '@/lib/cn'
import { markBox, markPaths, onDark } from './mark'

interface LogoMarkProps {
  className?: string
  /** `mono` draws everything in the current text colour, for stamps and single-colour print. */
  tone?: 'colour' | 'on-dark' | 'mono'
  title?: string
}

const pulseStroke = { colour: 'var(--primary)', 'on-dark': onDark.pulse, mono: 'currentColor' }
const dotFill = { colour: 'var(--ai)', 'on-dark': onDark.dot, mono: 'currentColor' }

/** A ring that reads as C for city, with a heartbeat leaving through the opening. Stands still. */
export function LogoMark({ className, tone = 'colour', title }: LogoMarkProps) {
  return (
    <svg viewBox={markBox} fill="none" className={cn('h-8 w-auto', className)} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <g strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <path data-part="ring" d={markPaths.ring} stroke="currentColor" />
        <path data-part="pulse" d={markPaths.pulse} stroke={pulseStroke[tone]} />
      </g>
      <circle data-part="dot" {...markPaths.dot} fill={dotFill[tone]} />
    </svg>
  )
}

/** The same mark with a heartbeat. The rhythm is in styles/heartbeat.css. Give it a height; the width follows. */
export function LivingMark({ className, tone = 'colour' }: Pick<LogoMarkProps, 'className' | 'tone'>) {
  const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  return (
    <span aria-hidden data-theme={tone === 'on-dark' ? 'dark' : undefined} className={cn('living h-8', className)} style={{ '--living-dot': dotFill[tone] } as CSSProperties}>
      <span className="living-body">
        <span className="living-glow">
          <svg viewBox={markBox} {...line}>
            <g style={{ filter: 'blur(3.4px)' }}>
              <path d={markPaths.ring} stroke="var(--electric-deep)" strokeWidth="7" />
              <path d={markPaths.pulse} stroke="var(--electric)" strokeWidth="8" />
            </g>
          </svg>
        </span>
        <LogoMark tone={tone} className="h-full" />
        <span className="living-run">
          <span><svg viewBox={markBox} {...line}><path d={markPaths.pulse} stroke="var(--flash)" strokeWidth="4" /></svg></span>
        </span>
        <span className="living-signal" />
      </span>
    </span>
  )
}

interface LogoProps extends Omit<LogoMarkProps, 'title'> {
  size?: 'sm' | 'md' | 'lg'
  /** Artwork that stands still, for showing the drawing itself. */
  still?: boolean
}

const sizes = {
  sm: { mark: 'h-6', word: 'text-[1.0625rem]', gap: 'gap-2' },
  md: { mark: 'h-8', word: 'text-[1.375rem]', gap: 'gap-2.5' },
  lg: { mark: 'h-14', word: 'text-[2.5rem]', gap: 'gap-4' },
}

export function Logo({ size = 'md', tone = 'colour', still, className }: LogoProps) {
  const s = sizes[size]
  const Mark = still ? LogoMark : LivingMark
  return (
    <span className={cn('inline-flex items-center', s.gap, className)}>
      <Mark tone={tone} className={s.mark} />
      <span className={cn('display-face leading-none tracking-[-0.03em] whitespace-nowrap', s.word)}>
        CityPulse{' '}
        <span style={{ color: tone === 'mono' ? undefined : tone === 'on-dark' ? onDark.pulse : 'var(--primary)' }}>AI</span>
      </span>
    </span>
  )
}

/** Standalone SVG source for the download buttons on the Brand page. */
export function markSvg(variant: 'light' | 'dark' | 'mono') {
  const c = {
    light: ['#0c2227', '#0b6075', '#b01e6b'],
    dark: ['#ffffff', '#6fd0e3', '#f0529c'],
    mono: ['#000000', '#000000', '#000000'],
  }[variant]
  const { ring, pulse, dot } = markPaths
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${markBox}" fill="none"><g stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="${ring}" stroke="${c[0]}"/><path d="${pulse}" stroke="${c[1]}"/></g><circle cx="${dot.cx}" cy="${dot.cy}" r="${dot.r}" fill="${c[2]}"/></svg>`
}
