import { ArrowRight, ChevronLeft } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { Button, categoryIcon, ChipGroup, SeverityBadge, Switch } from '@/components/ui'
import { buildFeed } from '@/domain/community'
import type { AlertPreferences, CategoryId } from '@/domain/types'
import { isLive } from '@/lib/mode'
import { ease } from '@/lib/motion'
import { safeNext } from '@/lib/nextPath'
import { useCommunity, usePublicReports, useViewer } from '@/store/community'
import { useDirectory } from '@/store/directory'
import { toast } from '@/store/toast'
import { AuthLayout } from './AuthLayout'

const steps = ['area', 'interests', 'alerts'] as const

/** Shows what a choice of area means straight away, using the reports already in the city. */
function AreaPreview({ area }: { area: string | null }) {
  const reports = usePublicReports()
  const [now] = useState(Date.now)
  const open = buildFeed(reports, { sort: 'for-you', state: 'open', area, category: null }, null, now)
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={area ?? 'city'} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ duration: 0.28, ease: ease.out }}>
        <p className="display-face tabular text-display">{open.length}</p>
        <p className="mt-1 text-[1.0625rem] text-side-ink">open {open.length === 1 ? 'report' : 'reports'} {area ? `in ${area}` : 'across Karachi'} right now</p>
        <ul className="mt-6 divide-y divide-side-line border-y border-side-line max-lg:hidden">
          {open.slice(0, 3).map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-4 py-3">
              <span className="min-w-0 truncate text-body">{r.title}</span>
              <SeverityBadge level={r.severity} />
            </li>
          ))}
          {open.length === 0 && <li className="py-3 text-body text-side-ink-2">Nothing open here. You could be the first to report.</li>}
        </ul>
        {!isLive && <p className="mt-4 text-small text-side-ink-2 max-lg:hidden">Demo data</p>}
      </motion.div>
    </AnimatePresence>
  )
}

export default function Onboarding() {
  const [params] = useSearchParams()
  const viewer = useViewer()
  const updateCitizen = useCommunity((s) => s.updateCitizen)
  const { areas, categories } = useDirectory()
  const [index, setIndex] = useState(0)
  const [home, setHome] = useState<string | null>(viewer?.homeArea ?? null)
  const [followed, setFollowed] = useState<string[]>(viewer?.followedAreas ?? [])
  const [interests, setInterests] = useState<CategoryId[]>(viewer?.interests ?? [])
  const [alerts, setAlerts] = useState<AlertPreferences>(viewer?.alerts ?? { replies: true, statusChanges: true, areaAlerts: true })
  const [hideName, setHideName] = useState(viewer?.hideName ?? false)

  if (!viewer) return <Navigate to="/sign-in" replace />
  if (viewer.onboarded) return <Navigate to={safeNext(params.get('next'))} replace />

  const step = steps[index]
  const last = index === steps.length - 1
  const save = (skipped: boolean) => {
    updateCitizen(viewer.id, { homeArea: home, followedAreas: followed.filter((a) => a !== home), interests, alerts, hideName, onboarded: true })
    toast.success(`Welcome, ${viewer.name.split(' ')[0]}`, skipped ? 'You can finish setting up from your profile.' : 'Your feed now starts with what is close to you.')
  }
  const toggle = (key: keyof AlertPreferences) => (on: boolean) => setAlerts((a) => ({ ...a, [key]: on }))

  return (
    <AuthLayout steady title="Set up your account" aside={<AreaPreview area={home} />}>
      <div className="mb-8 flex items-center gap-4">
        <div role="progressbar" aria-label="Set-up progress" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={index + 1} aria-valuetext={`Step ${index + 1} of ${steps.length}`} className="flex flex-1 gap-1.5">
          {steps.map((s, i) => (
            <span key={s} className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken">
              <span className="block size-full origin-left rounded-full bg-primary transition-transform duration-300 ease-out" style={{ transform: `scaleX(${i <= index ? 1 : 0})` }} />
            </span>
          ))}
        </div>
        <Button variant="ghost" size="sm" onClick={() => save(true)}>Skip for now</Button>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16, transition: { duration: 0.12 } }} transition={{ duration: 0.28, ease: ease.out }}>
          {step === 'area' && (
            <>
              <h1 className="text-h1">Where do you live?</h1>
              <p className="mt-2 mb-6 text-[1.0625rem] leading-relaxed text-ink-2">Reports from this area come first. We never ask for your street or house number.</p>
              <ChipGroup single label="Home area" options={areas.map((a) => ({ value: a, label: a }))} value={home ? [home] : []} onValueChange={(v) => setHome(v[0] ?? null)} />
            </>
          )}
          {step === 'interests' && (
            <>
              <h1 className="text-h1">What do you want to hear about?</h1>
              <p className="mt-2 mb-6 text-[1.0625rem] leading-relaxed text-ink-2">Choose any problems you care about. You will still see everything serious near you.</p>
              <ChipGroup label="Problems to follow" options={categories.map((c) => ({ value: c.id, label: c.label, icon: categoryIcon[c.id] }))} value={interests} onValueChange={setInterests} />
              <h2 className="mt-8 text-h3">Other areas you pass through</h2>
              <p className="mt-1 mb-3 text-body text-ink-2">Work, school or family.</p>
              <ChipGroup label="Other areas" options={areas.filter((a) => a !== home).map((a) => ({ value: a, label: a }))} value={followed.filter((a) => a !== home)} onValueChange={setFollowed} />
            </>
          )}
          {step === 'alerts' && (
            <>
              <h1 className="text-h1">When should we tell you?</h1>
              <p className="mt-2 mb-4 text-[1.0625rem] leading-relaxed text-ink-2">Alerts appear inside CityPulse AI. Change these at any time.</p>
              <div className="divide-y divide-line border-y border-line">
                <Switch label="Someone replies to me" detail="Answers to your comments" checked={alerts.replies} onCheckedChange={toggle('replies')} />
                <Switch label="A report changes" detail="Yours, and any you follow" checked={alerts.statusChanges} onCheckedChange={toggle('statusChanges')} />
                <Switch label="Something serious happens nearby" detail={home ? `In ${home} and areas you follow` : 'In areas you follow'} checked={alerts.areaAlerts} onCheckedChange={toggle('areaAlerts')} />
                <Switch label="Hide my name" detail={`Neighbours see “A resident of ${home ?? 'Karachi'}” instead`} checked={hideName} onCheckedChange={setHideName} />
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="mt-8 flex justify-between gap-3">
        {index > 0 ? <Button variant="ghost" icon={ChevronLeft} onClick={() => setIndex(index - 1)}>Back</Button> : <span />}
        <Button size="lg" trailingIcon={ArrowRight} disabled={step === 'area' && !home} onClick={() => (last ? save(false) : setIndex(index + 1))}>{last ? 'Open my feed' : 'Continue'}</Button>
      </div>
    </AuthLayout>
  )
}
