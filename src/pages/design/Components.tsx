import { ArrowRight, Ellipsis, Flag, Inbox, MapPin, Pencil, Phone, Plus, Send, Share2, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { PageHeader, Section } from '@/components/PageHeader'
import {
  Accordion, AiTag, Alert, Avatar, Badge, Button, Card, CardHeader, CategoryIcon, Checkbox, DemoTag, Dialog, DialogClose, Drawer, EmptyState,
  Field, IconButton, Input, Menu, Pagination, Popover, Progress, RadioGroup, Segmented, Select, SeverityBadge, Skeleton, StatCard, StatusBadge,
  Switch, Table, Tabs, Textarea, Tooltip,
} from '@/components/ui'
import type { CityDataSource } from '@/data/source'
import { useCityData } from '@/data/useCityData'
import { severityOrder, statusOrder } from '@/domain/report'
import { toast } from '@/store/toast'

const sections = [
  ['buttons', 'Buttons'], ['inputs', 'Inputs'], ['cards', 'Cards'], ['badges', 'Badges'],
  ['navigation', 'Navigation'], ['overlays', 'Overlays'], ['feedback', 'Feedback'], ['data', 'Data'],
] as const

function Buttons() {
  const [sending, setSending] = useState(false)
  const send = () => {
    setSending(true)
    setTimeout(() => {
      setSending(false)
      toast.success('Update sent', 'A demo message. Nothing left your browser.')
    }, 1400)
  }
  return (
    <Card className="grid gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button icon={Plus} onClick={() => toast.success('Primary action', 'One per screen.')}>Report an issue</Button>
        <Button variant="secondary" icon={Share2} onClick={() => toast.info('Secondary action', 'Sits beside the primary one.')}>Share</Button>
        <Button variant="ghost" onClick={() => toast.info('Quiet action', 'For cancel, skip and similar.')}>Skip for now</Button>
        <Button variant="ai" icon={Sparkles} onClick={() => toast.ai('AI action', 'Pink only when a model does the work. Simulated here.')}>Suggest a category</Button>
        <Button variant="danger" icon={Trash2} onClick={() => toast.error('Destructive action', 'Always confirm it in a dialog first.')}>Delete draft</Button>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-6">
        <Button size="lg" trailingIcon={ArrowRight} onClick={() => toast.info('Large button', 'For wizards and landing pages.')}>Continue</Button>
        <Button icon={Send} loading={sending} onClick={send}>{sending ? 'Sending' : 'Send update'}</Button>
        <Button size="sm" variant="secondary" onClick={() => toast.info('Small button', 'For toolbars and tables.')}>Assign</Button>
        <Button disabled>Unavailable</Button>
        <Tooltip content="Flag this report"><IconButton icon={Flag} label="Flag this report" variant="secondary" onClick={() => toast.info('Flagged for review')} /></Tooltip>
      </div>
    </Card>
  )
}

const formData = async (source: CityDataSource) => ({ areas: await source.listAreas(), departments: await source.listDepartments() })

function Inputs() {
  const { data } = useCityData(formData)
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')
  const [area, setArea] = useState<string>()
  const [errors, setErrors] = useState<{ phone?: string; area?: string }>({})
  const [alerts, setAlerts] = useState(true)
  const [anonymous, setAnonymous] = useState(false)
  const [channel, setChannel] = useState('app')

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const next = {
      phone: /^03\d{2}[- ]?\d{7}$/.test(phone.trim()) ? undefined : 'Use a mobile number like 0300 1234567.',
      area: area ? undefined : 'Choose the area you live in.',
    }
    setErrors(next)
    if (!next.phone && !next.area) toast.success('Preferences saved', 'A demo form. Nothing left your browser.')
    else requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
  }

  return (
    <Card>
      <form noValidate onSubmit={submit} className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
        <div className="grid content-start gap-5">
          <Field label="Mobile number" hint="Used only for updates on your reports." error={errors.phone}>
            <Input icon={Phone} inputMode="tel" autoComplete="off" placeholder="0300 1234567" value={phone} onChange={(e) => { setPhone(e.target.value); setErrors((x) => ({ ...x, phone: undefined })) }} />
          </Field>
          <Field label="Home area" error={errors.area}>
            <Select placeholder="Choose an area" options={(data?.areas ?? []).map((a) => ({ value: a, label: a }))} value={area} onValueChange={(v) => { setArea(v); setErrors((x) => ({ ...x, area: undefined })) }} />
          </Field>
          <Field label="Department to follow" optional>
            <Select placeholder="None" options={(data?.departments ?? []).map((d) => ({ value: d.id, label: d.name, detail: d.remit }))} />
          </Field>
          <Field label="Anything we should know" optional hint={`${note.length} of 200 characters`}>
            <Textarea maxLength={200} placeholder="For example, water enters our street from the nullah side" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        <div className="grid content-start gap-4">
          <div>
            <p className="mb-1 text-small font-semibold">Send updates by</p>
            <RadioGroup label="Send updates by" value={channel} onValueChange={setChannel} options={[
              { value: 'app', label: 'App notification' },
              { value: 'sms', label: 'SMS', detail: 'Works without mobile data' },
              { value: 'both', label: 'Both' },
            ]} />
          </div>
          <div className="border-t border-line pt-3">
            <Switch label="Flood alerts for my area" detail="Sent day or night when water is rising" checked={alerts} onCheckedChange={setAlerts} />
            <Checkbox label="Hide my name on public reports" detail="Departments can still contact you" checked={anonymous} onCheckedChange={setAnonymous} />
          </div>
          <div className="flex gap-3 border-t border-line pt-5">
            <Button type="submit">Save preferences</Button>
            <Button variant="ghost" onClick={() => { setPhone(''); setNote(''); setArea(undefined); setErrors({}) }}>Clear</Button>
          </div>
        </div>
      </form>
    </Card>
  )
}

function Cards() {
  return (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      <Card>
        <CardHeader title="Standard card" description="Groups one idea" action={
          <Menu trigger={<IconButton icon={Ellipsis} label="Card actions" size="sm" className="-mt-1 -mr-1.5" />} entries={[
            { label: 'Edit', icon: Pencil, onSelect: () => toast.info('Edit selected') },
            { label: 'Share', icon: Share2, onSelect: () => toast.info('Share selected') },
            { label: 'Delete', icon: Trash2, danger: true, onSelect: () => toast.error('Delete selected') },
          ]} />
        } />
        <p className="text-body text-ink-2">A flat surface with a hairline edge. No shadow until something floats.</p>
      </Card>
      <button type="button" onClick={() => toast.info('Card opened', 'The whole surface is the target.')} className="rounded-lg text-left">
        <Card interactive className="h-full">
          <div className="flex items-center gap-3"><CategoryIcon id="road" /><SeverityBadge level="high" /></div>
          <h3 className="mt-3 text-h3">Interactive card</h3>
          <p className="mt-0.5 text-body text-ink-2">Lifts on hover. Use it only when the whole card opens something.</p>
        </Card>
      </button>
      <StatCard label="Median time to resolve (demo)" value="31 hr" change="6 hr faster" better note="than last week" />
    </div>
  )
}

function Badges() {
  const groups = [
    { label: 'Severity', nodes: severityOrder.map((s) => <SeverityBadge key={s} level={s} />) },
    { label: 'Status', nodes: statusOrder.map((s) => <StatusBadge key={s} status={s} />) },
    { label: 'Honesty labels', nodes: [<AiTag key="ai" />, <DemoTag key="demo" />] },
    { label: 'General', nodes: [<Badge key="n">Gulshan-e-Iqbal</Badge>, <Badge key="p" tone="primary">Following</Badge>, <Badge key="s" tone="success">Verified official</Badge>, <Badge key="i" tone="info">New</Badge>] },
  ]
  return (
    <Card className="divide-y divide-line py-1">
      {groups.map((g) => (
        <div key={g.label} className="grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[9rem_1fr]">
          <p className="text-small leading-6 text-ink-3">{g.label}</p>
          <div className="flex flex-wrap gap-x-4 gap-y-2">{g.nodes}</div>
        </div>
      ))}
    </Card>
  )
}

function NavigationParts() {
  const [view, setView] = useState<'list' | 'map' | 'both'>('list')
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card>
        <Tabs label="Report details" items={[
          { value: 'details', label: 'Details', content: <p className="text-body text-ink-2">The cover has been missing since Tuesday. A tyre marks the spot, but it cannot be seen at night.</p> },
          { value: 'updates', label: 'Updates', count: 2, content: <p className="text-body text-ink-2">KMC accepted the report, then assigned it to the Gulshan road crew.</p> },
          { value: 'evidence', label: 'Evidence', count: 3, content: <p className="text-body text-ink-2">Two photos from citizens and one from the field officer.</p> },
        ]} />
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <Segmented label="View" value={view} onValueChange={setView} options={[{ value: 'list', label: 'List' }, { value: 'map', label: 'Map' }, { value: 'both', label: 'Both' }]} />
          <span aria-live="polite" className="text-small text-ink-3">Showing {view === 'both' ? 'list and map' : view}</span>
        </div>
      </Card>
      <Card className="py-2">
        <Accordion items={[
          { id: 'who', title: 'Who sees my name?', content: 'Departments always do, so they can reach you. The public sees it only if you allow it.' },
          { id: 'ai', title: 'Does AI decide what gets fixed?', content: 'No. AI suggests a category, severity and department. A person can change every one of them.' },
          { id: 'reject', title: 'What if my report is not accepted?', content: 'You get the reason and can appeal. An administrator reads every appeal.' },
        ]} />
      </Card>
    </div>
  )
}

function Overlays() {
  return (
    <Card className="flex flex-wrap items-center gap-3">
      <Dialog
        trigger={<Button variant="secondary">Open dialog</Button>}
        title="Mark this drain as fixed?"
        description="The citizen who reported it will be asked to confirm. You cannot edit the evidence afterwards."
        footer={
          <>
            <DialogClose><Button variant="ghost">Keep open</Button></DialogClose>
            <DialogClose><Button onClick={() => toast.success('Marked as fixed', 'A demo action.')}>Mark as fixed</Button></DialogClose>
          </>
        }
      />
      <Drawer
        trigger={<Button variant="secondary">Open side panel</Button>}
        title="Open manhole outside NIPA"
        description="Gulshan-e-Iqbal, 1 hr ago"
        footer={<DialogClose><Button>Done</Button></DialogClose>}
      >
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2"><SeverityBadge level="high" /><DemoTag /><StatusBadge status="assigned" /></div>
          <p className="text-body text-ink-2">Side panels show detail without losing the list or map behind them.</p>
          <Progress label="AI confidence (simulated)" value={88} tone="ai" />
        </div>
      </Drawer>
      <Drawer side="bottom" trigger={<Button variant="secondary">Open bottom sheet</Button>} title="Filter the map" description="On phones, filters and details rise from the bottom, within thumb reach." footer={<DialogClose><Button>Apply</Button></DialogClose>}>
        <SheetFilters />
      </Drawer>
      <Popover label="Nagan Chowrangi summary" trigger={<Button variant="secondary" icon={MapPin}>Open popover</Button>}>
        <p className="font-semibold">Nagan Chowrangi</p>
        <p className="mt-0.5 text-small text-ink-2">3 open reports within 500 m, based on demo data.</p>
      </Popover>
      <Tooltip content="Short hints only. Never hide something people need."><Button variant="ghost">Hover for a tooltip</Button></Tooltip>
    </Card>
  )
}

function SheetFilters() {
  const [layers, setLayers] = useState({ flooding: true, traffic: false })
  return (
    <div className="max-w-md">
      <Switch label="Flooding" checked={layers.flooding} onCheckedChange={(flooding) => setLayers((l) => ({ ...l, flooding }))} />
      <Switch label="Traffic" checked={layers.traffic} onCheckedChange={(traffic) => setLayers((l) => ({ ...l, traffic }))} />
    </div>
  )
}

function Feedback() {
  const [progress, setProgress] = useState(40)
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card className="grid gap-3">
        <Alert title="Heavy rain expected after 4 pm" tone="warning">Avoid the Liaquatabad and KPT underpasses. Demo alert.</Alert>
        <Alert title="AI was unsure about this photo" tone="ai">Simulated result. A moderator will check it.</Alert>
        <Alert title="Officer verified">Imran Qureshi can now accept reports.</Alert>
        <Alert title="Resolution confirmed" tone="success">Thank you. This report is closed.</Alert>
        <Alert title="Upload failed" tone="critical" action={<Button size="sm" variant="secondary" onClick={() => toast.success('Photo uploaded', 'A demo retry.')}>Try again</Button>}>The connection dropped. Your photo is still here.</Alert>
      </Card>
      <div className="grid gap-5">
        <Card>
          <Progress label="Uploading street-photo.jpg" value={progress} />
          <div className="mt-4 flex gap-2">
            <Button size="sm" variant="secondary" disabled={progress === 100} onClick={() => setProgress((p) => Math.min(100, p + 20))}>Advance</Button>
            <Button size="sm" variant="ghost" onClick={() => setProgress(0)}>Restart</Button>
          </div>
        </Card>
        <Card>
          <div role="status" aria-label="Loading example" className="flex gap-3">
            <Skeleton className="size-10 rounded-md" />
            <div className="grid flex-1 gap-2"><Skeleton className="w-3/4" /><Skeleton className="w-1/2" /><Skeleton className="mt-2 h-12 w-full rounded-md" /></div>
          </div>
        </Card>
        <Card padded={false}><EmptyState icon={Inbox} title="No reports waiting" action={<Button variant="secondary" onClick={() => toast.info('Queue refreshed', 'Still nothing new.')}>Check again</Button>}>New reports for your department will appear here.</EmptyState></Card>
      </div>
    </div>
  )
}

const listReports = (source: CityDataSource) => source.listSampleReports()
const PAGE_SIZE = 3

function Data() {
  const { data: reports = [] } = useCityData(listReports)
  const [page, setPage] = useState(1)
  const pageCount = Math.max(1, Math.ceil(reports.length / PAGE_SIZE))
  return (
    <Card>
      <CardHeader title="Latest reports" action={<DemoTag />} />
      <Table
        caption="Latest demo reports"
        rows={reports.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
        rowKey={(r) => r.id}
        columns={[
          { key: 'report', header: 'Report', className: 'min-w-72', cell: (r) => (
            <span className="flex items-center gap-3"><CategoryIcon id={r.category} size="sm" /><span><span className="block font-semibold">{r.title}</span><span className="tabular block text-small text-ink-3">{r.id}, {r.area}</span></span></span>
          ) },
          { key: 'severity', header: 'Severity', cell: (r) => <SeverityBadge level={r.severity} /> },
          { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
          { key: 'reported', header: 'Reported', className: 'whitespace-nowrap text-ink-2', cell: (r) => r.reported },
        ]}
      />
      <div className="mt-4 flex items-center justify-between gap-4 border-t border-line pt-4">
        <div className="flex items-center gap-2 text-small text-ink-2"><Avatar name="Ayesha Siddiqui" size="sm" /><span className="max-sm:hidden">Ayesha Siddiqui</span></div>
        <Pagination page={page} pageCount={pageCount} onPageChange={setPage} />
      </div>
    </Card>
  )
}

export default function Components() {
  // The browser looks for #section before this lazy screen exists, so honour the link once mounted.
  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (!id) return
    const timer = setTimeout(() => document.getElementById(id)?.scrollIntoView(), 50)
    return () => clearTimeout(timer)
  }, [])
  return (
    <>
      <PageHeader title="Components" description="Every part later phases are built from. All of them work here: click, type, tab and break them." />
      <nav aria-label="Component groups" className="sticky top-16 z-10 -mx-4 mb-8 overflow-x-auto border-b border-line bg-canvas px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6">
        <ul className="flex gap-1 py-2">
          {sections.map(([id, label]) => (
            <li key={id}><Link to={`#${id}`} replace className="flex h-9 items-center rounded-md px-3 pointer-coarse:h-11 text-body font-semibold whitespace-nowrap text-ink-2 transition-colors duration-150 hover:bg-hover hover:text-ink">{label}</Link></li>
          ))}
        </ul>
      </nav>
      <div className="[&_section]:scroll-mt-14">
        <Section id="buttons" title="Buttons" description="A second tone sweeps in on hover and the button gives slightly when pressed."><Buttons /></Section>
        <Section id="inputs" title="Inputs" description="Submit it empty to see how errors read." from="right"><Inputs /></Section>
        <Section id="cards" title="Cards" from="centre"><Cards /></Section>
        <Section id="badges" title="Badges" description="Colour never works alone. Each one carries a shape or a word as well." from="left"><Badges /></Section>
        <Section id="navigation" title="Navigation"><NavigationParts /></Section>
        <Section id="overlays" title="Overlays" description="Escape closes all of them and focus returns to where you were." from="right"><Overlays /></Section>
        <Section id="feedback" title="Feedback" from="centre"><Feedback /></Section>
        <Section id="data" title="Data"><Data /></Section>
      </div>
    </>
  )
}
