import { CircleCheck, CircleX } from 'lucide-react'
import { useLayoutEffect, useState } from 'react'
import { Reveal } from '@/components/motion/Reveal'
import { PageHeader, Section } from '@/components/PageHeader'
import { AiTag, Button, Card, CategoryIcon, SeverityBadge, StatusBadge, Table } from '@/components/ui'
import { severityMeta, severityOrder } from '@/domain/report'
import { copyText } from '@/lib/clipboard'
import { cn } from '@/lib/cn'
import { contrastPairs, contrastRatio } from '@/lib/contrast'
import { useTheme } from '@/store/theme'

/** Reads live token values, so this page can never drift from tokens.css. */
function useTokens() {
  const theme = useTheme((s) => s.resolved)
  const [read, setRead] = useState<(name: string) => string>(() => () => '')
  useLayoutEffect(() => {
    const styles = getComputedStyle(document.documentElement)
    setRead(() => (name: string) => styles.getPropertyValue(name).trim())
  }, [theme])
  return read
}

const groups = [
  {
    title: 'Harbour',
    description: 'The platform itself. Primary actions, links, selection and progress.',
    tokens: ['--side', '--primary-hover', '--primary', '--primary-ink', '--primary-soft'],
  },
  {
    title: 'Bougainvillea',
    description: 'AI output, and nothing else. If it is pink, a model suggested it.',
    tokens: ['--ai-hover', '--ai', '--ai-ink', '--ai-soft'],
  },
  {
    title: 'Neutrals',
    description: 'Tinted toward harbour so greys never look dirty beside it.',
    tokens: ['--ink', '--ink-2', '--ink-3', '--line-strong', '--line', '--hover', '--sunken', '--canvas', '--surface'],
  },
]

function Swatch({ token, value }: { token: string; value: string }) {
  return (
    <button type="button" onClick={() => copyText(`var(${token})`)} aria-label={`Copy ${token}, ${value}`} className="group text-left transition-transform duration-150 ease-out active:scale-[0.97]">
      <span style={{ background: `var(${token})` }} className="block h-18 rounded-md border border-line transition-transform duration-200 ease-out group-hover:-translate-y-0.5" />
      <span className="mt-2 block text-small font-semibold">{token.slice(2)}</span>
      <span className="tabular block text-small text-ink-3 uppercase">{value}</span>
    </button>
  )
}

function ThemeSample({ theme }: { theme: 'light' | 'dark' }) {
  return (
    <div data-theme={theme} className="bg-canvas p-5 text-ink sm:p-7">
      <p className="mb-3 text-small text-ink-3">{theme === 'light' ? 'Light, for daylight and phones outdoors' : 'Dark, for control rooms and night shifts'}</p>
      <Card>
        <div className="flex items-start gap-3">
          <CategoryIcon id="flooding" />
          <div className="min-w-0 flex-1">
            <h3 className="text-h3">Knee-deep water at Nagan Chowrangi</h3>
            <p className="text-small text-ink-3">North Karachi, 18 min ago</p>
          </div>
        </div>
        <p className="mt-3 text-body text-ink-2">Two lanes toward Sakhi Hassan are closed. Motorbikes are stalling.</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <SeverityBadge level="critical" /><AiTag /><StatusBadge status="in_progress" />
        </div>
      </Card>
    </div>
  )
}

export default function Colour() {
  const read = useTokens()
  const { resolved, setPreference } = useTheme()
  const results = contrastPairs.map((p) => {
    const [fg, bg] = [read(p.fg), read(p.bg)]
    const ratio = fg && bg ? contrastRatio(fg, bg) : 0
    return { ...p, ratio, pass: ratio >= p.min }
  })
  const failing = results.filter((r) => !r.pass).length

  return (
    <>
      <PageHeader title="Colour" description="Three jobs, three families. Harbour is the platform, bougainvillea is the AI, and the severity scale is the city talking." />

      {groups.map((g) => (
        <section key={g.title} className="mt-10 grid gap-x-10 gap-y-4 first:mt-0 lg:grid-cols-[15rem_1fr]">
          <Reveal from="left">
            <h2 className="text-h2">{g.title}</h2>
            <p className="mt-1 text-body text-ink-2">{g.description}</p>
          </Reveal>
          <Reveal stagger from="right" className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-5">
            {g.tokens.map((t) => <Swatch key={t} token={t} value={read(t)} />)}
          </Reveal>
        </section>
      ))}

      <Section title="Severity" description="Used for danger, never for decoration. Every level pairs its colour with its own shape and a word.">
        <Card padded={false} className="grid overflow-hidden sm:grid-cols-2 lg:grid-cols-4">
          {severityOrder.map((level) => (
            <div key={level} className="border-line p-5 max-lg:border-b lg:border-r lg:last:border-r-0">
              <span style={{ background: `var(--${level})` }} className="mb-4 block h-12 rounded-sm" />
              <SeverityBadge level={level} />
              <p className="mt-2 text-small text-ink-2">{severityMeta[level].meaning}</p>
            </div>
          ))}
        </Card>
      </Section>

      <Section title="Both themes, one component" description="The same card, rendered twice. Only the tokens change." from="centre">
        <div className="grid overflow-hidden rounded-lg border border-line lg:grid-cols-2">
          <ThemeSample theme="light" />
          <ThemeSample theme="dark" />
        </div>
      </Section>

      <Section title="Contrast" description="Measured live from the current theme. Text needs 4.5 to 1. Icons and outlines need 3 to 1.">
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p role="status" className={cn('flex items-center gap-2 font-semibold', failing ? 'text-critical-ink' : 'text-success-ink')}>
              {failing ? <CircleX size={20} aria-hidden /> : <CircleCheck size={20} aria-hidden />}
              {failing ? `${failing} of ${results.length} pairs fail` : `All ${results.length} pairs pass`} in the {resolved} theme
            </p>
            <Button size="sm" variant="secondary" onClick={() => setPreference(resolved === 'dark' ? 'light' : 'dark')}>Check the {resolved === 'dark' ? 'light' : 'dark'} theme</Button>
          </div>
          <Table
            caption="Contrast ratios"
            rows={results}
            rowKey={(r) => r.label}
            columns={[
              { key: 'sample', header: 'Sample', cell: (r) => <span style={{ color: `var(${r.fg})`, background: `var(${r.bg})` }} className="grid h-8 w-14 place-items-center rounded-sm border border-line font-semibold">Aa</span> },
              { key: 'label', header: 'Used for', cell: (r) => r.label, className: 'min-w-48' },
              { key: 'need', header: 'Needs', cell: (r) => <span className="tabular text-ink-3">{r.min}</span> },
              { key: 'ratio', header: 'Measured', cell: (r) => <span className={cn('tabular font-semibold', !r.pass && 'text-critical-ink')}>{r.ratio.toFixed(1)}{!r.pass && ' (fails)'}</span> },
            ]}
          />
        </Card>
      </Section>
    </>
  )
}
