import {
  ArrowRight, Camera, Check, Copy, Download, Eye, Flag, Pencil, Plus, Search, SearchX, Send, Share2, Sparkles, Upload, X, type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Reveal } from '@/components/motion/Reveal'
import { PageHeader, Section } from '@/components/PageHeader'
import { Button, Card, categoryIcon, CategoryIcon, EmptyState, SearchInput, severityIcon, StatusRing } from '@/components/ui'
import { navItems } from '@/config/navigation'
import type { CityDataSource } from '@/data/source'
import { useCityData } from '@/data/useCityData'
import { severityMeta, statusMeta, statusOrder } from '@/domain/report'
import type { CategoryId, Severity } from '@/domain/types'
import { copyText } from '@/lib/clipboard'

const civicData = async (source: CityDataSource) => ({
  categories: await source.listCategories(),
  departments: await source.listDepartments(),
})

const actions: Record<string, LucideIcon> = {
  Add: Plus, Search, Edit: Pencil, Share: Share2, Send, Upload, Download, 'Take photo': Camera, Copy, View: Eye, Flag, Confirm: Check, Close: X, Continue: ArrowRight, 'AI suggestion': Sparkles,
}

const library: { name: string; group: string; icon: LucideIcon }[] = [
  ...(Object.keys(severityIcon) as Severity[]).map((s) => ({ name: severityMeta[s].label, group: 'Severity', icon: severityIcon[s] })),
  ...(Object.keys(categoryIcon) as CategoryId[]).map((c) => ({ name: c[0]!.toUpperCase() + c.slice(1), group: 'Category', icon: categoryIcon[c] })),
  ...Object.entries(actions).map(([name, icon]) => ({ name, group: 'Action', icon })),
  ...navItems.filter((item, i) => navItems.findIndex((n) => n.label === item.label) === i).map((n) => ({ name: n.label, group: 'Navigation', icon: n.icon })),
]

export default function Icons() {
  const [query, setQuery] = useState('')
  const { data } = useCityData(civicData)
  const q = query.trim().toLowerCase()
  const shown = library.filter((i) => `${i.name} ${i.group}`.toLowerCase().includes(q))

  return (
    <>
      <PageHeader title="Icons" description="Lucide outlines at one weight. Three symbol families carry meaning: category, severity and status." />

      <Section title="Categories" description="Neutral tiles. Colour beside a category always means severity, so the two never compete.">
        <Reveal stagger from="centre" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {data?.categories.map((c) => (
            <Card key={c.id} className="p-4">
              <CategoryIcon id={c.id} />
              <h3 className="mt-3 text-h3">{c.label}</h3>
              <p className="mt-0.5 text-small text-ink-2">{c.example}</p>
              <p className="mt-2 text-small text-ink-3">Goes to {data.departments.find((d) => d.id === c.departmentId)?.shortName}</p>
            </Card>
          ))}
        </Reveal>
      </Section>

      <Section title="Report status" description="The ring fills as a report moves forward, so a list can be scanned without reading a word." from="right">
        <Card padded={false} className="grid overflow-hidden md:grid-cols-2">
          {statusOrder.map((s) => (
            <div key={s} className="flex items-center gap-4 border-b border-line px-5 py-3.5 last:border-b-0 md:last:col-span-2">
              <StatusRing status={s} size={26} />
              <div>
                <p className="font-semibold">{statusMeta[s].label}</p>
                <p className="text-small text-ink-3">{statusMeta[s].meaning}</p>
              </div>
            </div>
          ))}
        </Card>
      </Section>

      <Section title="Library" description="Select an icon to copy its label.">
        <SearchInput label="Search icons" placeholder="Search icons" value={query} onValueChange={setQuery} className="mb-4 max-w-sm" />
        {shown.length ? (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(7.25rem,1fr))] gap-2">
            {shown.map(({ name, group, icon: Icon }) => (
              <li key={`${group}-${name}`}>
                <button type="button" onClick={() => copyText(name)} className="group grid h-full w-full justify-items-center gap-2 rounded-md border border-line bg-surface px-2 py-4 text-center transition-[border-color,scale] duration-150 ease-out hover:border-primary active:scale-[0.97]">
                  <Icon size={24} strokeWidth={1.75} aria-hidden className="transition-transform duration-200 ease-out group-hover:scale-115 group-hover:text-primary" />
                  <span className="text-small leading-tight text-ink-2">{name}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Card><EmptyState icon={SearchX} title={`No icon called “${query.trim()}”`} action={<Button variant="secondary" onClick={() => setQuery('')}>Show all icons</Button>}>Try a plainer word, such as water, map or send.</EmptyState></Card>
        )}
      </Section>
    </>
  )
}
