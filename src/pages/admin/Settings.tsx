import { Megaphone, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { resetDemo } from '@/app/demo'
import { isLive } from '@/lib/mode'
import { ServiceList, useServices } from '@/components/admin/Health'
import { OfficeGate } from '@/components/admin/Office'
import { percent } from '@/components/admin/words'
import { Reveal } from '@/components/motion/Reveal'
import { PageHeader } from '@/components/PageHeader'
import { Button, Card, CardHeader, DemoTag, Dialog, DialogClose, Field, Input, Segmented, Select, Switch, Textarea } from '@/components/ui'
import { ANNOUNCEMENT_MAX, journeyDayOptions, reasonProblem, staffHourOptions, type Announcement } from '@/domain/platform'
import { afterSaving, saveSettings } from '@/store/admin'
import { usePlatform } from '@/store/platform'
import { toast } from '@/store/toast'

const tones: { value: Announcement['tone']; label: string }[] = [{ value: 'info', label: 'News' }, { value: 'warning', label: 'Warning' }]
const onOff = (on: boolean) => (on ? 'On' : 'Off')

function AnnouncementCard() {
  const current = usePlatform((s) => s.settings.announcement)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [tone, setTone] = useState<Announcement['tone']>('info')
  const [asked, setAsked] = useState(false)
  const problems = { title: title.trim().length < 3 ? 'Give it a short title.' : undefined, body: reasonProblem(body, ANNOUNCEMENT_MAX) ?? undefined }
  const publish = () => {
    if (problems.title || problems.body) return setAsked(true)
    const next = { title: `${title.trim().replace(/[.!]$/, '')}.`, body: body.trim(), tone }
    if (!saveSettings({ announcement: next }, { label: 'Announcement', before: current?.title ?? '', after: `${next.title} ${next.body}` })) return
    afterSaving(() => toast.success('Published', 'It is at the top of every screen, for everyone.'))
    setTitle('')
    setBody('')
    setAsked(false)
  }
  return (
    <Card>
      <CardHeader level={2} title="Announcement" description="One message at the top of every screen, for citizens, departments and administrators." />
      {current ? (
        <div className="grid gap-3"><p className="rounded-md bg-sunken p-3.5 text-body"><strong>{current.title}</strong> {current.body}</p><div><Button size="sm" variant="secondary" icon={Trash2} onClick={() => { if (saveSettings({ announcement: null }, { label: 'Announcement', before: current.title, after: '' })) toast.info('Announcement taken down') }}>Take it down</Button></div></div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); publish() }} className="grid gap-4">
          <div><Segmented label="Kind" options={tones} value={tone} onValueChange={setTone} /></div>
          <Field label="Title" error={asked ? problems.title : undefined}><Input maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Heavy rain tonight" /></Field>
          <Field label="Message" error={asked ? problems.body : undefined} hint={`Up to ${ANNOUNCEMENT_MAX} characters.`}><Textarea rows={2} className="min-h-18" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Avoid underpasses after 8 pm. Departments are on extra shifts." /></Field>
          <div><Button type="submit" icon={Megaphone}>Publish</Button></div>
        </form>
      )}
    </Card>
  )
}

function Screen() {
  const settings = usePlatform((s) => s.settings)
  const services = useServices()
  const [resetting, setResetting] = useState(false)
  const flip = (key: 'signUps' | 'newReports' | 'readComments', label: string) => (on: boolean) => void saveSettings({ [key]: on }, { label, before: onOff(!on), after: onOff(on) })
  const alert = (key: keyof typeof settings.alerts, label: string) => (on: boolean) => void saveSettings({ alerts: { ...settings.alerts, [key]: on } }, { label, before: onOff(!on), after: onOff(on) })
  const reset = async () => {
    setResetting(true)
    await resetDemo({ stay: true })
    setResetting(false)
    toast.success('Demo data restored', 'Every report, account, rule and boundary is back at its starting point.')
  }
  return (
    <>
      <PageHeader title="Settings" description="Changes save as you make them, and each one is in the audit log." aside={<DemoTag />} />
      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">
        <Reveal from="left" className="grid min-w-0 grid-cols-1 gap-5">
          <AnnouncementCard />
          <Card>
            <CardHeader level={2} title="What citizens can do" className="mb-1" />
            <div className="divide-y divide-line">
              <Switch label="Join" detail="People who have an account can always sign in" checked={settings.signUps} onCheckedChange={flip('signUps', 'New accounts')} />
              <Switch label="Send new reports" detail="Switch off only when the platform cannot keep up. Drafts are kept" checked={settings.newReports} onCheckedChange={flip('newReports', 'New reports')} />
            </div>
          </Card>
          <Card>
            <CardHeader level={2} title="Alerts the platform sends" description="Citizens still choose their own on top of this" className="mb-1" />
            <div className="divide-y divide-line">
              <Switch label="Progress on a report" checked={settings.alerts.status} onCheckedChange={alert('status', 'Progress alerts')} />
              <Switch label="Something serious nearby" checked={settings.alerts.area} onCheckedChange={alert('area', 'Area alerts')} />
              <Switch label="Trouble on a saved commute" checked={settings.alerts.commute} onCheckedChange={alert('commute', 'Commute alerts')} />
            </div>
          </Card>
        </Reveal>
        <Reveal from="right" className="grid min-w-0 grid-cols-1 gap-5">
          <Card>
            <CardHeader level={2} title="AI" description="The AI never removes anything. It asks a person." className="mb-1" />
            <div className="divide-y divide-line">
              <Switch label="Read new comments" detail="For insults, adverts and private details" checked={settings.readComments} onCheckedChange={flip('readComments', 'AI reads comments')} />
              <p className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-body"><span>Ask a person when it is less than <strong className="tabular">{percent(settings.sure)}</strong> sure</span><Button asChild size="sm" variant="secondary"><Link to="/admin/intelligence?view=model">Change</Link></Button></p>
            </div>
          </Card>
          <Card>
            <CardHeader level={2} title="Safety and privacy" />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Staff are signed out after"><Select value={String(settings.staffHours)} onValueChange={(v) => void saveSettings({ staffHours: Number(v) }, { label: 'Staff session', before: `${settings.staffHours} hours`, after: `${v} hours` })} options={staffHourOptions.map((h) => ({ value: String(h), label: `${h} hours` }))} /></Field>
              <Field label="Past journeys are kept for" hint="Applied the next time the app opens."><Select value={String(settings.journeyDays)} onValueChange={(v) => void saveSettings({ journeyDays: Number(v) }, { label: 'Journey history', before: `${settings.journeyDays} days`, after: `${v} days` })} options={journeyDayOptions.map((d) => ({ value: String(d), label: d === 365 ? 'One year' : `${d} days` }))} /></Field>
            </div>
          </Card>
          {!isLive && <><Card><CardHeader level={2} title="Connections" description="What is real in this demo, and what stands in for it" className="mb-1" /><ServiceList services={services} /></Card>
          <Card className="border-dashed border-line-strong bg-transparent">
            <DemoTag>Demo control</DemoTag>
            <p className="mt-3 text-body text-ink-2">Puts every report, account, decision, rule and boundary back to where the demo starts. You stay signed in.</p>
            <Dialog
              trigger={<Button variant="secondary" size="sm" icon={RotateCcw} loading={resetting} className="mt-3">Reset demo data</Button>}
              title="Reset demo data?"
              description="Everything anyone did in this browser is removed, the audit log included. This cannot be undone."
              footer={<><DialogClose><Button variant="ghost">Keep everything</Button></DialogClose><DialogClose><Button variant="danger" onClick={reset}>Reset demo data</Button></DialogClose></>}
            />
          </Card></>}
        </Reveal>
      </div>
    </>
  )
}

export default function Settings() {
  return <OfficeGate><Screen /></OfficeGate>
}
