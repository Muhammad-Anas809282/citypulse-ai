import { LogOut, Pencil, RotateCcw } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { resetDemo } from '@/app/demo'
import { isLive } from '@/lib/mode'
import { AccountOnly } from '@/components/community/AccountOnly'
import { ProfileView } from '@/components/community/ProfileView'
import { Reveal } from '@/components/motion/Reveal'
import { Button, Card, CardHeader, categoryIcon, ChipGroup, Dialog, DialogClose, Field, Input, Select, Switch, Textarea } from '@/components/ui'
import { BIO_LIMIT, NAME_LIMIT, nameProblem } from '@/domain/community'
import type { AlertPreferences, Citizen } from '@/domain/types'
import { useCommunity } from '@/store/community'
import { useDirectory } from '@/store/directory'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'

const PushSwitch = import.meta.env.VITE_DATA_MODE === 'live' ? lazy(() => import('@/components/community/PushSwitch')) : null

function EditDetails({ viewer }: { viewer: Citizen }) {
  const updateCitizen = useCommunity((s) => s.updateCitizen)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(viewer.name)
  const [bio, setBio] = useState(viewer.bio)
  const [error, setError] = useState<string>()
  const left = BIO_LIMIT - bio.length

  const change = (next: boolean) => {
    setOpen(next)
    if (next) { setName(viewer.name); setBio(viewer.bio); setError(undefined) }
  }
  const save = () => {
    const problem = nameProblem(name)
    if (problem) return setError(problem)
    if (left < 0) return
    updateCitizen(viewer.id, { name: name.trim(), bio: bio.trim() })
    setOpen(false)
    toast.success('Profile updated')
  }
  return (
    <Dialog
      open={open}
      onOpenChange={change}
      trigger={<Button variant="secondary" icon={Pencil}>Edit details</Button>}
      title="Edit details"
      description="Neighbours can see both of these."
      footer={<><DialogClose><Button variant="ghost">Cancel</Button></DialogClose><Button onClick={save}>Save changes</Button></>}
    >
      <form id="details" noValidate onSubmit={(e) => { e.preventDefault(); save() }} className="grid gap-5">
        <Field label="Name" error={error}><Input autoComplete="name" maxLength={NAME_LIMIT + 10} value={name} onChange={(e) => { setName(e.target.value); setError(undefined) }} /></Field>
        <Field label="About you" optional hint={left >= 0 ? `${left} characters left` : undefined} error={left < 0 ? `${-left} characters too long` : undefined}><Textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} /></Field>
        <button type="submit" hidden />
      </form>
    </Dialog>
  )
}

function Settings({ viewer }: { viewer: Citizen }) {
  const updateCitizen = useCommunity((s) => s.updateCitizen)
  const { areas, categories } = useDirectory()
  const signOut = useSession((s) => s.signOut)
  const navigate = useNavigate()
  const [resetting, setResetting] = useState(false)
  const update = (changes: Partial<Citizen>) => updateCitizen(viewer.id, changes)
  const alert = (key: keyof AlertPreferences) => (on: boolean) => update({ alerts: { ...viewer.alerts, [key]: on } })
  const reset = async () => {
    setResetting(true)
    await resetDemo()
    setResetting(false)
    toast.success('Demo data restored', 'You are signed in as Ayesha Siddiqui.')
  }

  return (
    <div className="mt-10 grid gap-5">
      <h2 className="text-h2">Settings</h2>
      <Reveal from="left">
        <Card id="areas" className="scroll-mt-14">
          <CardHeader title="Areas and interests" description="These decide what your feed shows first. Changes save as you make them." />
          <div className="grid gap-6">
            <Field label="Home area" className="max-w-xs"><Select value={viewer.homeArea ?? undefined} placeholder="Choose an area" onValueChange={(homeArea) => update({ homeArea, followedAreas: viewer.followedAreas.filter((a) => a !== homeArea) })} options={areas.map((a) => ({ value: a, label: a }))} /></Field>
            <div className="grid gap-2"><p className="text-small font-semibold">Other areas you follow</p><ChipGroup label="Other areas you follow" options={areas.filter((a) => a !== viewer.homeArea).map((a) => ({ value: a, label: a }))} value={viewer.followedAreas} onValueChange={(followedAreas) => update({ followedAreas })} /></div>
            <div className="grid gap-2"><p className="text-small font-semibold">Problems you care about</p><ChipGroup label="Problems you care about" options={categories.map((c) => ({ value: c.id, label: c.label, icon: categoryIcon[c.id] }))} value={viewer.interests} onValueChange={(interests) => update({ interests })} /></div>
          </div>
        </Card>
      </Reveal>
      <Reveal from="right">
        <Card id="alerts" className="scroll-mt-14">
          <CardHeader title="Alerts and privacy" className="mb-1" />
          <div className="divide-y divide-line">
            <Switch label="Someone replies to me" detail="Answers to your comments" checked={viewer.alerts.replies} onCheckedChange={alert('replies')} />
            <Switch label="A report changes" detail="Yours, and any you follow" checked={viewer.alerts.statusChanges} onCheckedChange={alert('statusChanges')} />
            <Switch label="Something serious happens nearby" detail="In your home area and areas you follow" checked={viewer.alerts.areaAlerts} onCheckedChange={alert('areaAlerts')} />
            {PushSwitch && <Suspense fallback={null}><PushSwitch /></Suspense>}
            <Switch label="Hide my name" detail={`Neighbours see “A resident of ${viewer.homeArea ?? 'Karachi'}” and cannot open this profile`} checked={viewer.hideName} onCheckedChange={(hideName) => update({ hideName })} />
          </div>
        </Card>
      </Reveal>
      <Reveal from="below" className="flex flex-wrap gap-2">
        <Button variant="secondary" icon={LogOut} onClick={() => { signOut(); navigate('/sign-in') }}>Sign out</Button>
        {!isLive && <Dialog
          trigger={<Button variant="ghost" icon={RotateCcw} loading={resetting}>Reset demo data</Button>}
          title="Reset demo data?"
          description="Your reports, comments, confirmations and any accounts you made in this browser are removed. This cannot be undone."
          footer={<><DialogClose><Button variant="ghost">Keep everything</Button></DialogClose><DialogClose><Button variant="danger" onClick={reset}>Reset demo data</Button></DialogClose></>}
        />}
      </Reveal>
    </div>
  )
}

function OwnProfile({ viewer }: { viewer: Citizen }) {
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.querySelector(hash)?.scrollIntoView()
  }, [hash])
  return <ProfileView citizen={viewer} own actions={<EditDetails viewer={viewer} />}><Settings viewer={viewer} /></ProfileView>
}

export default function Profile() {
  return <AccountOnly title="Sign in to see your profile" why="Your reports, confirmations and settings live here." path="/citizen/profile">{(viewer) => <OwnProfile key={viewer.id} viewer={viewer} />}</AccountOnly>
}
