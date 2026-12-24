import { FilterX } from 'lucide-react'
import type { ReactNode } from 'react'
import { activeFilters, type AgeFilter } from '@/domain/explorer'
import { severityMeta, severityOrder } from '@/domain/report'
import type { DepartmentId } from '@/domain/types'
import { useDirectory } from '@/store/directory'
import { Alert, Button, categoryIcon, ChipGroup, Field, Segmented, Select, severityIcon, Switch } from '../ui'
import { ageOptions, confirmedOptions, stateOptions } from './describe'
import { useExplorer } from './Explorer'

const ANY = 'any'

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section><h3 className="mb-2 text-body font-semibold">{title}</h3>{children}</section>
)

export function FiltersPanel() {
  const { reports, shown, view, setFilter, clearFilters, toggleLayer } = useExplorer()
  const { categories, departments, areas } = useDirectory()
  const { filter: f, layers } = view
  const count = activeFilters(f).length
  const hidden = !layers.includes('reports') && !layers.includes('heat')
  return (
    <div className="grid gap-6">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p role="status" className="text-body text-ink-2"><strong className="tabular text-ink">{shown.length}</strong> of {reports.length} reports match</p>
        {count > 0 && <Button variant="ghost" size="sm" icon={FilterX} onClick={clearFilters}>Clear {count === 1 ? 'filter' : `${count} filters`}</Button>}
      </div>
      {hidden && <Alert title="Reports are switched off" action={<Button variant="secondary" size="sm" onClick={() => toggleLayer('reports', true)}>Show reports</Button>}>These filters change citizen reports and the heatmap.</Alert>}
      <Group title="Open or closed"><Segmented label="Open or closed" options={stateOptions} value={f.state} onValueChange={(state) => setFilter({ state })} /></Group>
      <Group title="How serious"><ChipGroup label="How serious" options={severityOrder.map((s) => ({ value: s, label: severityMeta[s].label, icon: severityIcon[s] }))} value={f.severities} onValueChange={(v) => setFilter({ severities: severityOrder.filter((s) => v.includes(s)) })} /></Group>
      <Group title="Kind of problem"><ChipGroup label="Kind of problem" options={categories.map((c) => ({ value: c.id, label: c.label, icon: categoryIcon[c.id] }))} value={f.categories} onValueChange={(v) => setFilter({ categories: categories.map((c) => c.id).filter((c) => v.includes(c)) })} /></Group>
      <div className="grid gap-4">
        <Field label="Area"><Select value={f.area ?? ANY} onValueChange={(v) => setFilter({ area: v === ANY ? null : v })} options={[{ value: ANY, label: 'All areas' }, ...areas.map((a) => ({ value: a, label: a }))]} /></Field>
        <Field label="Department"><Select value={f.department ?? ANY} onValueChange={(v) => setFilter({ department: v === ANY ? null : (v as DepartmentId) })} options={[{ value: ANY, label: 'All departments' }, ...departments.map((d) => ({ value: d.id, label: d.name }))]} /></Field>
        <Field label="Reported"><Select value={f.age} onValueChange={(v) => setFilter({ age: v as AgeFilter })} options={ageOptions} /></Field>
      </div>
      <Group title="Confirmed by"><Segmented label="Confirmed by" options={confirmedOptions} value={String(f.confirmed)} onValueChange={(v) => setFilter({ confirmed: Number(v) })} /></Group>
      <Switch label="Past target only" detail="Repairs that are taking longer than promised" checked={f.late} onCheckedChange={(late) => setFilter({ late })} />
    </div>
  )
}
