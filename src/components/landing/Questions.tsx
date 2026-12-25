import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { aboutPath } from '@/config/public'
import { isLive } from '@/lib/mode'
import { Reveal } from '../motion/Reveal'
import { Accordion, Button } from '../ui'
import { Column, Part } from './parts'

const demoAnswers = [
  { id: 'who', title: 'Is this run by the city?', content: 'No. It is a demonstration built for a hackathon. No Karachi department runs it, and nothing you send here reaches one.' },
  { id: 'ai', title: 'Is the AI real?', content: 'Not yet. Rules in your browser stand in for Gemini, so the demo works without a network. Everything they produce is marked in pink and says it is simulated, so you can always tell it from what a person wrote.' },
  { id: 'name', title: 'Who can see my name?', content: 'Your neighbours, unless you hide it in your profile. Then they see “A resident of” and your area. Administrators can look behind that when someone breaks the rules, and every look is written in the audit log.' },
  { id: 'no', title: 'What if a department says no?', content: 'It has to give a reason. You then have 14 days to ask for a second look, and an administrator answers it, not the department that refused.' },
  { id: 'language', title: 'Which languages can I write in?', content: 'English, Urdu and Roman Urdu. Write the way you would tell a neighbour. The buttons and menus are in English for now.' },
  { id: 'data', title: 'Where does what I type go?', content: 'It stays in this browser. There is no server behind the demo. “Reset demo data” on the About page removes all of it.' },
]
/** A live build keeps what people send, so three of the answers are different ones. */
const liveAnswers: Record<string, string> = {
  who: 'No. CityPulse AI was built for a hackathon, and no Karachi department has joined it yet. Until one does, nothing you send here reaches one. In an emergency, call Rescue 1122.',
  ai: 'Sometimes. When Google’s Gemini is switched on, it reads your report and photos, after phone numbers, CNICs and email addresses are taken out of the words. Otherwise simple word rules do it. Either way the answer is marked in pink, and you have the last word.',
  data: 'To our server. Neighbours can see your report, its photos and your comments, but never your email address. Photos are drawn again before they are kept, so the place and time a phone hides inside them are gone.',
}
const answers = isLive ? demoAnswers.map((a) => ({ ...a, content: liveAnswers[a.id] ?? a.content })) : demoAnswers

export function Questions() {
  return (
    <Part id="questions" label="Questions">
      <Column className="grid grid-cols-1 gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <Reveal from="left">
          <h2 className="text-title">Fair questions</h2>
          <p className="mt-5 max-w-sm text-lead text-ink-2">What is real here, what is not, and what happens to the things you write.</p>
          <Button asChild variant="secondary" trailingIcon={ArrowRight} className="mt-7"><Link to={aboutPath}>{isLive ? 'About CityPulse AI' : 'About this demo'}</Link></Button>
        </Reveal>
        <Reveal from="right" className="border-y border-line [&_button]:min-h-16 [&_button]:text-h3"><Accordion items={answers} /></Reveal>
      </Column>
    </Part>
  )
}
