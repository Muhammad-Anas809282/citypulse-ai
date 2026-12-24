import { Building2, ChevronDown, Undo2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useState, type ReactNode } from 'react'
import { severityMeta, severityOrder, targetText } from '@/domain/report'
import { corrections, expectedDepartment, SURE, type DraftChoices, type Suggestion, type Triage } from '@/domain/reporting'
import type { CategoryId, DepartmentId, Severity, TriageField } from '@/domain/types'
import { cn } from '@/lib/cn'
import { ease } from '@/lib/motion'
import { useDirectory } from '@/store/directory'
import { useDraft } from '@/store/draft'
import { AiTag, Button, Card, CategoryIcon, categoryIcon, ChipGroup, RadioGroup, SeverityMark } from '../ui'

/** How sure the model is, in words and as a bar. Never a bare number with no meaning. */
function Confidence({ value }: { value: number }) {
  const percent = Math.round(value * 100)
  return (
    <span className="inline-flex items-center gap-2 text-small font-semibold text-ai-ink">
      <span aria-hidden className="h-1.5 w-14 overflow-hidden rounded-full bg-ai-soft"><span className="block h-full rounded-full bg-ai" style={{ width: `${percent}%` }} /></span>
      <span className="tabular">{percent}% sure</span>
    </span>
  )
}

interface RowProps {
  label: string
  icon: ReactNode
  value: string
  detail?: string
  suggestion: Suggestion<unknown> | null
  changed: boolean
  /** Said in place of the AI's reasons, when the answer follows from something the person chose. */
  follows?: string
  onUndo: () => void
  /** Open from the start, for answers the model is unsure of. */
  startOpen?: boolean
  editor: (close: () => void) => ReactNode
}

function Row({ label, icon, value, detail, suggestion, changed, follows, onUndo, startOpen = false, editor }: RowProps) {
  const [open, setOpen] = useState(startOpen)
  const id = useId()
  return (
    <li className="py-5 first:pt-0 last:pb-0">
      {/* On a phone the reasons run under the button, so they get the width. */}
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-4">
        {icon}
        <div className="min-w-0">
          <p className="text-small text-ink-3">{label}</p>
          <p className="display-face text-h2">{value}</p>
        </div>
        <Button variant="secondary" size="sm" trailingIcon={ChevronDown} aria-expanded={open} aria-controls={id} aria-label={`Change ${label.toLowerCase()}`} onClick={() => setOpen(!open)} className={cn('[&_svg]:transition-transform', open && '[&_svg]:rotate-180')}>Change</Button>
        <div className="col-start-2 col-end-4 min-w-0 sm:col-end-3">
          {detail && <p className="mt-0.5 text-small text-ink-2">{detail}</p>}
          <div className="mt-2 grid gap-1">
            {changed ? (
              <p className="flex flex-wrap items-center gap-x-2 text-small font-semibold text-primary-ink">
                You changed this
                <button type="button" onClick={onUndo} className="inline-flex min-h-8 items-center gap-1 rounded-sm font-semibold text-ink-2 underline underline-offset-3 hover:text-ink"><Undo2 size={14} aria-hidden />Undo</button>
              </p>
            ) : follows ? <p className="text-small text-ink-2">{follows}</p> : suggestion ? (
              <>
                {suggestion.confidence < SURE ? <span className="text-small font-semibold text-ai-ink">Not sure about this one. Please check it.</span> : <Confidence value={suggestion.confidence} />}
                <ul className="text-small text-ink-2">{suggestion.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
              </>
            ) : <p className="text-small font-semibold text-ai-ink">The AI could not tell. Please choose.</p>}
          </div>
        </div>
      </div>
      <div id={id}>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0, transition: { duration: 0.15 } }} transition={{ duration: 0.22, ease: ease.out }} className="overflow-hidden">
              <div className="pt-4">{editor(() => setOpen(false))}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </li>
  )
}

/** The three answers that decide what happens next. Each says why, and each can be changed. */
export function Ledger({ triage, choices }: { triage: Triage; choices: DraftChoices }) {
  const { categories, departments } = useDirectory()
  const { choose, chooseCategory } = useDraft()
  const changed = corrections(triage, choices, categories)
  const is = (field: TriageField) => changed.includes(field)
  const category = categories.find((c) => c.id === choices.category)
  const department = departments.find((d) => d.id === choices.departmentId)
  const expected = expectedDepartment(triage, choices.category, categories)
  return (
    <Card className="sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-3"><h2 className="text-h2">Suggested for you</h2><AiTag /></div>
      <ul className="divide-y divide-line">
        <Row
          label="Problem"
          icon={choices.category ? <CategoryIcon id={choices.category} /> : <span className="size-10 shrink-0 rounded-md border-2 border-dashed border-line-strong" />}
          value={category?.label ?? 'Not chosen yet'}
          suggestion={triage.category}
          changed={is('category')}
          onUndo={() => triage.category && chooseCategory(triage.category.value, categories)}
          startOpen={!choices.category || (triage.category !== null && triage.category.confidence < SURE && !is('category'))}
          editor={(close) => (
            <ChipGroup single label="Kind of problem" value={choices.category ? [choices.category] : []} onValueChange={([c]) => { chooseCategory(c as CategoryId, categories); close() }} options={categories.map((c) => ({ value: c.id, label: c.label, icon: categoryIcon[c.id] }))} />
          )}
        />
        <Row
          label="How serious"
          icon={<SeverityMark level={choices.severity} />}
          value={severityMeta[choices.severity].label}
          detail={severityMeta[choices.severity].meaning}
          suggestion={triage.severity}
          changed={is('severity')}
          onUndo={() => choose({ severity: triage.severity.value })}
          editor={(close) => (
            <RadioGroup label="How serious" value={choices.severity} onValueChange={(v) => { choose({ severity: v as Severity }); close() }} options={severityOrder.map((s) => ({ value: s, label: severityMeta[s].label, detail: severityMeta[s].meaning }))} />
          )}
        />
        <Row
          label="Goes to"
          icon={<span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary-soft text-primary-ink"><Building2 size={20} aria-hidden /></span>}
          value={department?.name ?? ''}
          detail={`Demo target: fixed within ${targetText(choices.severity)}.`}
          suggestion={triage.department}
          changed={is('department')}
          follows={choices.category && choices.category !== triage.category?.value ? 'Looks after the problem you chose.' : undefined}
          onUndo={() => choose({ departmentId: expected })}
          editor={(close) => (
            <RadioGroup label="Department" value={choices.departmentId} onValueChange={(v) => { choose({ departmentId: v as DepartmentId }); close() }} options={departments.map((d) => ({ value: d.id, label: d.name, detail: d.remit }))} />
          )}
        />
      </ul>
    </Card>
  )
}
