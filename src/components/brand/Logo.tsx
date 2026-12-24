import { cn } from '@/lib/cn'

/** Geometry shared by the static mark, the animated hero mark and the SVG downloads. */
export const markPaths = {
  ring: 'M34.6 13.4A15 15 0 1 0 34.6 34.6',
  pulse: 'M15 24h4.2l3.3-6.6 4.6 13L30 24h4.2',
  dot: { cx: 41.4, cy: 24, r: 3.3 },
}

interface LogoMarkProps {
  className?: string
  /** `mono` draws everything in the current text colour, for stamps and single-colour print. */
  tone?: 'colour' | 'on-dark' | 'mono'
  title?: string
}

const pulseStroke = { colour: 'var(--primary)', 'on-dark': '#6fd0e3', mono: 'currentColor' }
const dotFill = { colour: 'var(--ai)', 'on-dark': '#f0529c', mono: 'currentColor' }

/** A ring that reads as C for city, with a heartbeat leaving through the opening. */
export function LogoMark({ className, tone = 'colour', title }: LogoMarkProps) {
  return (
    <svg viewBox="5 5 41 38" fill="none" className={cn('h-8 w-auto', className)} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <g strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <path data-part="ring" d={markPaths.ring} stroke="currentColor" />
        <path data-part="pulse" d={markPaths.pulse} stroke={pulseStroke[tone]} />
      </g>
      <circle data-part="dot" {...markPaths.dot} fill={dotFill[tone]} />
    </svg>
  )
}

interface LogoProps extends Omit<LogoMarkProps, 'title'> {
  size?: 'sm' | 'md' | 'lg'
}

const sizes = {
  sm: { mark: 'h-6', word: 'text-[1.0625rem]', gap: 'gap-2' },
  md: { mark: 'h-8', word: 'text-[1.375rem]', gap: 'gap-2.5' },
  lg: { mark: 'h-14', word: 'text-[2.5rem]', gap: 'gap-4' },
}

export function Logo({ size = 'md', tone = 'colour', className }: LogoProps) {
  const s = sizes[size]
  return (
    <span className={cn('inline-flex items-center', s.gap, className)}>
      <LogoMark tone={tone} className={s.mark} />
      <span className={cn('display-face leading-none tracking-[-0.03em] whitespace-nowrap', s.word)}>
        CityPulse{' '}
        <span style={{ color: tone === 'mono' ? undefined : tone === 'on-dark' ? '#6fd0e3' : 'var(--primary)' }}>AI</span>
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
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="5 5 41 38" fill="none"><g stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="${ring}" stroke="${c[0]}"/><path d="${pulse}" stroke="${c[1]}"/></g><circle cx="${dot.cx}" cy="${dot.cy}" r="${dot.r}" fill="${c[2]}"/></svg>`
}
