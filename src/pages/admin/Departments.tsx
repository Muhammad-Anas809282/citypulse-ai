import { Building2, HardHat, KeyRound, MapPinned, Pencil, Plus, UserRoundPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { OfficeGate, useCityRecords, useOffice } from '@/components/admin/Office'
import { plural } from '@/components/admin/words'
import { PageHeader } from '@/components/PageHeader'
import { Reveal } from '@/components/motion/Reveal'
import { Avatar, Badge, Button, Card, categoryIcon, ChipGroup, DemoTag, Dialog, Drawer, Field, Input, Select, Skeleton } from '@/components/ui'
import { isOpen } from '@/domain/community'
import { isLate } from '@/domain/explorer'
import { figuresOf, hoursText, shareText, spanOf } from '@/domain/performance'
import { departmentIdFor, departmentProblems } from '@/domain/platform'
import type { CategoryId, Department } from '@/domain/types'
import { cn } from '@/lib/cn'
import { useLast } from '@/lib/useLast'
import { addOfficer, afterSaving, saveDepartment } from '@/store/admin'
import { toast } from '@/store/toast'

function DepartmentForm({ department, close }: { department?: Department; close: (id?: string) => void }) {
  const { departments, categories } = useOffice()
  const owned = categories.filter((c) => c.departmentId === department?.id).map((c) => c.id)
  const [form, setForm] = useState({ name: department?.name ?? '', shortName: department?.shortName ?? '', remit: department?.remit ?? '' })
  const [takes, setTakes] = useState<CategoryId[]>(owned)
  const [asked, setAsked] = useState(false)
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const problems = departmentProblems(form, departments.filter((d) => d.id !== department?.id))
  const moved = categories.filter((c) => takes.includes(c.id) && !owned.includes(c.id))
  const save = () => {
    if (Object.keys(problems).length) return setAsked(true)
    if (!saveDepartment({ id: department?.id, ...form }, takes)) return
    afterSaving(() => toast.success(department ? 'Department saved' : `${form.shortName.trim()} is on the platform`, department ? 'Every screen uses it from now on.' : 'It has one office for the whole city. Add officers, and let its staff in.'))
    close(department?.id ?? departmentIdFor(form.shortName))
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); save() }} className="grid gap-5 pb-5">
      <Field label="Full name" error={asked ? problems.name : undefined}><Input value={form.name} onChange={set('name')} placeholder="Karachi Parks and Horticulture" /></Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Short name" error={asked ? problems.shortName : undefined} hint="Shown on reports and maps."><Input value={form.shortName} onChange={set('shortName')} placeholder="Parks" /></Field>
        <Field label="Looks after" error={asked ? problems.remit : undefined}><Input value={form.remit} onChange={set('remit')} placeholder="Trees, parks and green belts" /></Field>
      </div>
      <div>
        <p className="mb-1 text-small font-semibold">Problems it handles</p>
        <p className="mb-2 text-small text-ink-3">Every problem has one owner. Choosing one here takes it from the department that has it now.</p>
        <ChipGroup label="Problems it handles" options={categories.map((c) => ({ value: c.id, label: c.label, icon: categoryIcon[c.id] }))} value={takes} onValueChange={(v) => setTakes([...new Set([...owned, ...v])])} />
        {moved.length > 0 && <p className="mt-3 text-small text-ink-2">New reports about {moved.map((c) => c.label.toLowerCase()).join(' and ')} will come here instead of {[...new Set(moved.map((c) => departments.find((d) => d.id === c.departmentId)?.shortName))].join(' and ')}. Open reports stay where they are.</p>}
      </div>
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => close()}>Cancel</Button><Button type="submit">{department ? 'Save' : 'Add department'}</Button></div>
    </form>
  )
}

function OfficerForm({ department, close }: { department: Department; close: () => void }) {
  const { zones, districts, categories } = useOffice()
  const own = zones.filter((z) => z.departmentId === department.id)
  const trades = categories.filter((c) => c.departmentId === department.id)
  const [name, setName] = useState('')
  const [post, setPost] = useState('')
  const [zoneId, setZone] = useState(own[0]?.id ?? '')
  const [skills, setSkills] = useState<CategoryId[]>(trades.map((c) => c.id))
  const [asked, setAsked] = useState(false)
  const errors = { name: name.trim().length < 3 ? 'Enter their full name.' : undefined, post: post.trim().length < 3 ? 'Say what they do.' : undefined }
  const save = () => {
    const zone = own.find((z) => z.id === zoneId)
    if (errors.name || errors.post || !zone) return setAsked(true)
    const at = districts.find((d) => zone.districts.includes(d.id))?.label ?? [24.8934, 67.0683]
    if (addOfficer({ id: `${department.id}-${crypto.randomUUID().slice(0, 8)}`, name: name.trim(), post: post.trim(), departmentId: department.id, zoneId, skills, capacity: 3, onShift: true, at })) afterSaving(() => toast.success(`${name.trim()} can be given jobs`, `They start in ${zone.name}.`))
    close()
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); save() }} className="grid gap-4 rounded-md border border-line p-4">
      <Field label="Name" error={asked ? errors.name : undefined}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Post" error={asked ? errors.post : undefined}><Input value={post} onChange={(e) => setPost(e.target.value)} placeholder="Crew lead" /></Field>
      <Field label="Home office"><Select value={zoneId} onValueChange={setZone} options={own.map((z) => ({ value: z.id, label: z.name }))} /></Field>
      {trades.length > 0 && <div><p className="mb-1.5 text-small font-semibold">Trades</p><ChipGroup label="Trades" options={trades.map((c) => ({ value: c.id, label: c.label }))} value={skills} onValueChange={setSkills} /></div>}
      <div className="flex gap-2"><Button type="submit" size="sm">Add officer</Button><Button size="sm" variant="ghost" onClick={close}>Cancel</Button></div>
    </form>
  )
}

function Details({ department, onEdit }: { department: Department; onEdit: () => void }) {
  const { officials, officers, zones, categories } = useOffice()
  const [adding, setAdding] = useState(false)
  const people = officials.filter((o) => o.departmentId === department.id)
  const crews = officers.filter((o) => o.departmentId === department.id)
  const own = zones.filter((z) => z.departmentId === department.id)
  const list = 'mt-2 grid gap-3'
  return (
    <div className="grid gap-7 pb-8">
      <div><p className="text-body text-ink-2">{department.remit}</p><ul className="mt-3 flex flex-wrap gap-1.5">{categories.filter((c) => c.departmentId === department.id).map((c) => <li key={c.id}><Badge icon={categoryIcon[c.id]}>{c.label}</Badge></li>)}</ul><Button size="sm" variant="secondary" icon={Pencil} onClick={onEdit} className="mt-4">Edit</Button></div>
      <section>
        <div className="flex items-center justify-between gap-3"><h3 className="text-h3">Who can sign in</h3><Button asChild size="sm" variant="ghost" icon={KeyRound}><Link to="/admin/verification?tab=staff">Manage access</Link></Button></div>
        {people.length ? <ul className={list}>{people.map((o) => <li key={o.id} className="flex items-center gap-2.5"><Avatar name={o.name} size="sm" /><span className="leading-tight"><span className="block text-body font-semibold">{o.name}</span><span className="block text-small text-ink-3">{o.title}, <span className="tabular">{o.staffNo}</span></span></span></li>)}</ul> : <p className="mt-1 text-body text-ink-2">Nobody yet. Its staff can ask for access from the staff sign-in page.</p>}
      </section>
      <section>
        <div className="flex items-center justify-between gap-3"><h3 className="text-h3">Field officers</h3>{!adding && own.length > 0 && <Button size="sm" variant="ghost" icon={UserRoundPlus} onClick={() => setAdding(true)}>Add one</Button>}</div>
        {adding && <div className="mt-2"><OfficerForm department={department} close={() => setAdding(false)} /></div>}
        {crews.length ? <ul className={list}>{crews.map((o) => <li key={o.id} className="flex items-center gap-2.5"><Avatar name={o.name} size="sm" /><span className="min-w-0 flex-1 leading-tight"><span className="block text-body font-semibold">{o.name}</span><span className="block text-small text-ink-3">{o.post}, {zones.find((z) => z.id === o.zoneId)?.name}</span></span><span className="text-small text-ink-3">{o.onShift ? 'On shift' : 'Off shift'}</span></li>)}</ul> : !adding && <p className="mt-1 text-body text-ink-2">No officers yet. Without one, no crew can be sent.</p>}
      </section>
      <section>
        <div className="flex items-center justify-between gap-3"><h3 className="text-h3">Offices</h3><Button asChild size="sm" variant="ghost" icon={MapPinned}><Link to={`/admin/jurisdictions?department=${department.id}`}>Boundaries</Link></Button></div>
        <ul className="mt-2 grid gap-1 text-body">{own.map((z) => <li key={z.id}>{z.name}</li>)}</ul>
      </section>
    </div>
  )
}

function Screen() {
  const { departments, published, officials, officers, now } = useOffice()
  const { records, ready } = useCityRecords()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState<Department | 'new' | null>(null)
  const open = departments.find((d) => d.id === params.get('department'))
  const panel = useLast(open)
  const choose = (id: string | null) => setParams(id ? { department: id } : {}, { replace: true, preventScrollReset: true })
  const cards = useMemo(() => departments.map((d) => {
    const own = published.filter((r) => r.departmentId === d.id && isOpen(r))
    return { d, open: own.length, late: own.filter((r) => isLate(r, now)).length, figures: figuresOf(records.filter((r) => r.departmentId === d.id), spanOf(now, 28)) }
  }), [departments, published, records, now])
  return (
    <>
      <PageHeader title="Departments" description={`${plural(departments.length, 'department')}, ${plural(officials.length, 'person', 'people')} at a desk and ${plural(officers.length, 'field officer')}.`} aside={<div className="flex flex-wrap items-center gap-3"><DemoTag /><Button icon={Plus} onClick={() => setEditing('new')}>Add a department</Button></div>} />
      <Reveal stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(({ d, open: count, late, figures }) => (
          <Card key={d.id} interactive className="relative flex h-full flex-col">
            <div className="flex items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-md bg-primary-soft text-primary-ink"><Building2 size={21} aria-hidden /></span>
              <div className="min-w-0"><h2 className="text-h3"><button type="button" onClick={() => choose(d.id)} className="text-left outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus">{d.shortName}</button></h2><p className="text-small text-ink-3">{d.name}</p></div>
            </div>
            <p className="mt-3 text-body text-ink-2">{d.remit}</p>
            <p className="mt-3 mb-4 flex flex-wrap gap-x-4 gap-y-1 text-small text-ink-2"><span className="flex items-center gap-1.5"><KeyRound size={14} aria-hidden className="text-ink-3" />{officials.filter((o) => o.departmentId === d.id).length} at the desk</span><span className="flex items-center gap-1.5"><HardHat size={14} aria-hidden className="text-ink-3" />{plural(officers.filter((o) => o.departmentId === d.id).length, 'officer')}</span></p>
            <dl className="mt-auto grid grid-cols-4 gap-2 border-t border-line pt-3 text-small">
              {([['Open', String(count), false], ['Late', String(late), late > 0], ['Typical fix', ready ? hoursText(figures.fixHours) : null, false], ['On target', ready ? shareText(figures.onTarget) : null, false]] as const).map(([label, value, alarm]) => <div key={label}><dt className="text-ink-3">{label}</dt><dd className={cn('tabular font-semibold', alarm && 'text-critical-ink')}>{value ?? <Skeleton className="mt-1 h-3.5 w-10" />}</dd></div>)}
            </dl>
          </Card>
        ))}
      </Reveal>
      <Drawer open={Boolean(open)} onOpenChange={(on) => !on && choose(null)} title={panel?.shortName ?? ''} description={panel?.name}>{panel && <Details key={panel.id} department={panel} onEdit={() => setEditing(panel)} />}</Drawer>
      <Dialog open={editing !== null} onOpenChange={(on) => !on && setEditing(null)} title={editing === 'new' ? 'Add a department' : 'Edit department'}>
        {editing && <DepartmentForm department={editing === 'new' ? undefined : editing} close={(id) => { setEditing(null); if (id) choose(id) }} />}
      </Dialog>
    </>
  )
}

export default function Departments() {
  return <OfficeGate><Screen /></OfficeGate>
}
