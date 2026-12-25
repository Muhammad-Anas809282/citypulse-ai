import { ArrowDown, ArrowUp, Minus, RotateCcw, Save } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { LeaveGuard } from '@/components/admin/LeaveGuard'
import { OfficeGate, useOffice } from '@/components/admin/Office'
import { plural } from '@/components/admin/words'
import { reportPath } from '@/components/community/parts'
import { factorText } from '@/components/department/words'
import { Reveal } from '@/components/motion/Reveal'
import { PageHeader } from '@/components/PageHeader'
import { Alert, Button, Card, CardHeader, DemoTag, Dialog, Field, severityIcon, Slider, Tabs, Textarea } from '@/components/ui'
import { modeText } from '@/config/travel'
import { askRisks } from '@/data/ai/readings/risks'
import { travelModes } from '@/domain/commute'
import { defaultRules, pointsTotal, previewRules, rulesProblem, WADE_RANGE, type PlatformRules } from '@/domain/platform'
import { noReading, type FactorId } from '@/domain/priority'
import { hoursAsText, severityMeta, severityOrder } from '@/domain/report'
import type { Report } from '@/domain/types'
import { cn } from '@/lib/cn'
import { useReading } from '@/lib/useReading'
import { afterSaving, saveRules } from '@/store/admin'
import { usePlatform } from '@/store/platform'
import { toast } from '@/store/toast'

const factors = Object.keys(defaultRules.points) as FactorId[]
const explain: Record<FactorId, string> = {
  severity: 'Low, moderate, high or critical', people: 'Neighbours who confirmed it', waiting: 'How much of the target is gone',
  danger: 'Read by the AI from the words', outlook: 'Forecast by the AI from water and traffic', returned: 'The citizen says the repair failed',
}
/** Targets jump in steps people actually use. */
const hourSteps = [1, 2, 4, 6, 8, 12, 24, 36, 48, 72, 96, 120, 168, 240, 336]
const nearestStep = (hours: number) => hourSteps.reduce((best, h, i) => (Math.abs(h - hours) < Math.abs(hourSteps[best]! - hours) ? i : best), 0)
const same = (a: PlatformRules, b: PlatformRules) => (['points', 'targets', 'wade'] as const).every((k) => Object.entries(a[k]).every(([key, v]) => (b[k] as Record<string, number>)[key] === v))

function changesBetween(a: PlatformRules, b: PlatformRules) {
  return [
    ...factors.filter((f) => a.points[f] !== b.points[f]).map((f) => ({ label: factorText[f], before: String(a.points[f]), after: String(b.points[f]) })),
    ...severityOrder.filter((s) => a.targets[s] !== b.targets[s]).map((s) => ({ label: `${severityMeta[s].label} target`, before: hoursAsText(a.targets[s]), after: hoursAsText(b.targets[s]) })),
    ...travelModes.filter((m) => a.wade[m] !== b.wade[m]).map((m) => ({ label: `${modeText[m].label} in water`, before: `${a.wade[m]} cm`, after: `${b.wade[m]} cm` })),
  ]
}

function Preview({ draft, saved }: { draft: PlatformRules; saved: PlatformRules }) {
  const { published, signals, departments, now } = useOffice()
  const { value: risks, status, retry } = useReading(() => askRisks(published, signals), [published, signals])
  const view = useMemo(() => previewRules(published, (r: Report) => risks?.get(r.id) ?? noReading, saved, draft, now), [published, risks, saved, draft, now])
  const late = view.lateAfter - view.lateBefore
  return (
    <Card>
      <CardHeader level={2} title="What it would change" description="The most urgent open reports in the city, with these rules" className="mb-2" />
      <p className="rounded-md bg-sunken px-3.5 py-2.5 text-body">{late === 0 ? `${plural(view.lateAfter, 'report is', 'reports are')} past target, as now.` : <><strong className="tabular">{view.lateAfter}</strong> {view.lateAfter === 1 ? 'report' : 'reports'} would be past target, {Math.abs(late)} {late > 0 ? 'more' : 'fewer'} than now.</>}</p>
      {status === 'error' && <div className="mt-3"><Alert tone="warning" title="The AI did not answer" action={<Button size="sm" variant="secondary" onClick={retry}>Try again</Button>}>These scores leave out what it reads and forecasts.</Alert></div>}
      <ol className="mt-2 divide-y divide-line">
        {view.rows.slice(0, 10).map((r, i) => {
          const Icon = r.moved > 0 ? ArrowUp : r.moved < 0 ? ArrowDown : Minus
          return (
            <li key={r.report.id} className="relative flex items-center gap-3 py-2.5">
              <span className="tabular w-5 text-right text-small text-ink-3">{i + 1}</span>
              <span className={cn('flex w-9 shrink-0 items-center gap-0.5 text-small font-semibold', r.moved === 0 ? 'text-ink-3' : 'text-primary')}><Icon size={14} strokeWidth={2.6} aria-hidden />{r.moved !== 0 && Math.abs(r.moved)}<span className="sr-only">{r.moved > 0 ? 'places up' : r.moved < 0 ? 'places down' : 'Same place'}</span></span>
              <span className="min-w-0 flex-1 leading-snug"><Link to={reportPath(r.report.id)} className="line-clamp-1 rounded-sm text-body font-semibold after:absolute after:inset-0 hover:text-primary">{r.report.title}</Link><span className="block text-small text-ink-3">{departments.find((d) => d.id === r.report.departmentId)?.shortName}, {severityMeta[r.report.severity].label.toLowerCase()}</span></span>
              <span className="tabular shrink-0 text-right text-small text-ink-3">{r.before !== r.after && <>{r.before} <span aria-hidden>→</span><span className="sr-only">becomes</span> </>}<span className="text-body font-semibold text-ai-ink">{r.after}</span></span>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

function Screen() {
  const saved = usePlatform((s) => s.rules)
  const [draft, setDraft] = useState(saved)
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState('')
  const dirty = !same(draft, saved)
  const problem = rulesProblem(draft)
  const total = pointsTotal(draft.points)
  const changes = changesBetween(saved, draft)
  const row = 'grid items-center gap-x-5 gap-y-1 py-3.5 first:pt-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_4.5rem]'
  const save = () => {
    if (saveRules(draft, changes, note)) afterSaving(() => toast.success('The new rules are in force', 'Every department’s queue is sorted by them now.'))
    setSaving(false)
    setNote('')
  }
  const points = (
    <Card>
      <CardHeader level={2} title="Points for each reason" description="A report collects points for every reason. The most it can reach is 100." />
      <ul className="divide-y divide-line">
        {factors.map((f) => (
          <li key={f} className={row}>
            <span><span className="block text-body font-semibold">{factorText[f]}</span><span className="block text-small text-ink-3">{explain[f]}</span></span>
            <Slider label={`Points for ${factorText[f].toLowerCase()}`} max={60} mark={saved.points[f]} value={draft.points[f]} text={`${draft.points[f]} points`} onValueChange={(v) => setDraft((d) => ({ ...d, points: { ...d.points, [f]: v } }))} />
            <span className="display-face tabular text-[1.25rem] sm:text-right">{draft.points[f]}</span>
          </li>
        ))}
      </ul>
      <p role="status" className={cn('mt-3 flex items-baseline justify-between gap-3 border-t border-line pt-3 text-body', total === 100 ? 'text-ink-2' : 'font-semibold text-critical-ink')}><span>{total === 100 ? 'They add up' : total < 100 ? `${100 - total} still to give` : `${total - 100} too many`}</span><span className="display-face tabular text-[1.25rem]">{total}</span></p>
    </Card>
  )
  const targets = (
    <Card>
      <CardHeader level={2} title="Time to fix" description="The target a department has, from the moment a report is sent. Citizens see it too." />
      <ul className="divide-y divide-line">
        {[...severityOrder].reverse().map((s) => {
          const Icon = severityIcon[s]
          return (
            <li key={s} className={row}>
              <span className="flex items-start gap-2"><Icon size={17} strokeWidth={2.4} aria-hidden className={cn('mt-1 shrink-0', { low: 'text-low', moderate: 'text-moderate', high: 'text-high', critical: 'text-critical' }[s])} /><span><span className="block text-body font-semibold">{severityMeta[s].label}</span><span className="block text-small text-ink-3">{severityMeta[s].meaning}</span></span></span>
              <Slider label={`Target for ${severityMeta[s].label.toLowerCase()}`} max={hourSteps.length - 1} mark={nearestStep(saved.targets[s])} value={nearestStep(draft.targets[s])} text={hoursAsText(draft.targets[s])} onValueChange={(i) => setDraft((d) => ({ ...d, targets: { ...d.targets, [s]: hourSteps[i]! } }))} />
              <span className="text-body font-semibold whitespace-nowrap sm:text-right">{hoursAsText(draft.targets[s])}</span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
  const water = (
    <Card>
      <CardHeader level={2} title="Water that stops a journey" description="Smart commute goes around water deeper than this, for each way of travelling." />
      <ul className="divide-y divide-line">
        {travelModes.map((m) => {
          const Icon = modeText[m].icon
          return (
            <li key={m} className={row}>
              <span className="flex items-center gap-2.5 text-body font-semibold"><Icon size={18} aria-hidden className="text-ink-3" />{modeText[m].label}</span>
              <Slider label={`Water limit for ${modeText[m].label.toLowerCase()}`} min={WADE_RANGE[0]} max={WADE_RANGE[1]} mark={saved.wade[m]} value={draft.wade[m]} text={`${draft.wade[m]} centimetres`} onValueChange={(v) => setDraft((d) => ({ ...d, wade: { ...d.wade, [m]: v } }))} />
              <span className="tabular text-body font-semibold sm:text-right">{draft.wade[m]} cm</span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
  return (
    <>
      <LeaveGuard when={dirty} />
      <PageHeader title="Priority rules" description="How every department’s queue is sorted, and how long a repair may take. Nothing changes until you save." aside={<DemoTag>Used by the whole demo</DemoTag>} />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <Tabs label="Rules" items={[{ value: 'points', label: 'Priority score', content: points }, { value: 'targets', label: 'Repair targets', content: targets }, { value: 'water', label: 'Travel limits', content: water }]} />
          {problem && <div className="mt-4"><Alert tone="warning" title="These rules cannot be saved yet">{problem}</Alert></div>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button icon={Save} disabled={!dirty || Boolean(problem)} onClick={() => setSaving(true)}>Save the rules</Button>
            <Button variant="ghost" disabled={!dirty} onClick={() => setDraft(saved)}>Undo my changes</Button>
            {!same(draft, defaultRules) && <Button variant="ghost" icon={RotateCcw} onClick={() => setDraft(defaultRules)}>Back to the first rules</Button>}
          </div>
        </div>
        <Reveal from="right" className="xl:sticky xl:top-22"><Preview draft={draft} saved={saved} /></Reveal>
      </div>
      <Dialog open={saving} onOpenChange={setSaving} title="Use these rules?" description={`${plural(changes.length, 'change')}, in force at once for every department and citizen.`}>
        <form onSubmit={(e) => { e.preventDefault(); save() }} className="grid gap-5 pb-5">
          <ul className="grid gap-1.5 text-body">{changes.map((c) => <li key={c.label} className="flex justify-between gap-4"><span className="text-ink-2">{c.label}</span><span className="tabular font-semibold"><s className="font-normal text-ink-3">{c.before}</s> {c.after}</span></li>)}</ul>
          <Field label="Why" optional hint="Kept in the audit log."><Textarea rows={2} className="min-h-18" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Quiet areas waited too long." /></Field>
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setSaving(false)}>Cancel</Button><Button type="submit">Use them</Button></div>
        </form>
      </Dialog>
    </>
  )
}

export default function Rules() {
  return <OfficeGate><Screen /></OfficeGate>
}
