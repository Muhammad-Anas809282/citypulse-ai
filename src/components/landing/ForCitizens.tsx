import { ArrowRight, BellRing, Building2, EyeOff, Scale, type LucideIcon } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { isLive } from '@/lib/mode'
import { useCommunity } from '@/store/community'
import { useDirectory } from '@/store/directory'
import { PersonAvatar, PersonName } from '../community/parts'
import { Reveal } from '../motion/Reveal'
import { wizardPath } from '../report/paths'
import { Button, categoryIcon } from '../ui'
import { Column, EnterLink, Part, PartTitle, useDemoDoor } from './parts'

/** Three kinds of problem and who answers for each, from the live directory. */
function Owners() {
  const { categories, departments } = useDirectory()
  return (
    <ul className="grid gap-2">
      {categories.filter((c) => ['flooding', 'streetlight', 'waste'].includes(c.id)).map((c) => {
        const Icon = categoryIcon[c.id]
        return (
          <li key={c.id} className="flex items-center gap-2.5 text-body">
            <Icon size={18} aria-hidden className="shrink-0 text-ink-3" />{c.label}
            <span aria-hidden className="h-px min-w-6 flex-1 bg-line" /><span className="sr-only">goes to</span>
            <span className="font-semibold">{departments.find((d) => d.id === c.departmentId)?.shortName}</span>
          </li>
        )
      })}
    </ul>
  )
}

/** Someone who chose to stay unnamed, exactly as neighbours see them. */
function Hidden() {
  const citizens = useCommunity((s) => s.citizens)
  const id = useMemo(() => citizens.find((c) => c.hideName)?.id, [citizens])
  return id ? <div className="flex items-center gap-3"><PersonAvatar id={id} /><span className="min-w-0"><PersonName id={id} className="block text-body font-semibold" /><span className="text-small text-ink-3">What everyone else sees</span></span></div> : null
}

const Example = ({ title, children }: { title: string; children: ReactNode }) => (
  <div><p className="text-body leading-snug font-semibold">{title}</p><p className="mt-1 text-small text-ink-2">{children}</p></div>
)

const reasons: { icon: LucideIcon; title: string; body: string; proof: ReactNode }[] = [
  { icon: Building2, title: 'No more guessing who to call', body: 'Say what is wrong and where. The report finds its own department, and is passed on if it reached the wrong one.', proof: <Owners /> },
  { icon: EyeOff, title: 'Your name can stay hidden', body: 'Neighbours see a resident of your area. Phone and CNIC numbers are caught before a report is posted.', proof: <Hidden /> },
  { icon: Scale, title: 'A “no” comes with a reason', body: 'A department that turns a report down has to say why. You can ask an administrator for a second look.', proof: <Example title="K-Electric did not accept this">Not enough detail to find it. Please send the number painted on the pole.</Example> },
  { icon: BellRing, title: 'A warning before you leave home', body: 'Save your way to work or university. If water or a closed road is on it, you hear half an hour before you set off.', proof: <Example title="Water on your way to university">Korangi Causeway is about 34 cm deep. Go by Shaheed-e-Millat Road instead.</Example> },
]

export function ForCitizens() {
  const door = useDemoDoor()
  return (
    <Part id="citizens" label="For citizens">
      <Column>
        <PartTitle title="For the people who live here" from="left">Reporting a broken street should take a minute, and you should always know what happened next.</PartTitle>
        <ul className="mt-12 border-t border-line">
          {reasons.map(({ icon: Icon, title, body, proof }, i) => (
            <li key={title} className="border-b border-line py-8 sm:py-10">
              <div className="grid grid-cols-1 items-start gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1.1fr)_minmax(0,1fr)]">
                <Reveal from="left"><h3 className="flex items-start gap-3.5 text-h1"><Icon size={28} aria-hidden className="mt-1 shrink-0 text-primary" />{title}</h3></Reveal>
                <Reveal from="below"><p className="max-w-md text-lead text-ink-2 max-lg:pl-[2.625rem]">{body}</p></Reveal>
                <Reveal from={i % 2 ? 'centre' : 'right'} className="max-lg:pl-[2.625rem]"><div className="rounded-lg border border-line bg-surface p-4">{proof}</div></Reveal>
              </div>
            </li>
          ))}
        </ul>
        <Reveal from="below" className="mt-10 flex flex-wrap items-center gap-3">
          <Button asChild size="lg" trailingIcon={ArrowRight}><EnterLink to={wizardPath()}>Report a problem</EnterLink></Button>
          {!isLive && <Button size="lg" variant="ghost" onClick={door.citizen} className="max-w-full shrink max-sm:h-auto max-sm:min-h-13 max-sm:px-4 max-sm:py-2 max-sm:whitespace-normal">Look around as Ayesha, a demo citizen</Button>}
        </Reveal>
      </Column>
    </Part>
  )
}
