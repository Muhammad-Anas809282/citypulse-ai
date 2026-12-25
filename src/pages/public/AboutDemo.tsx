import { ArrowRight, Play } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router'
import { EnterLink, Column } from '@/components/landing/parts'
import { ResetDemo } from '@/components/landing/ResetDemo'
import { SiteFooter } from '@/components/landing/SiteFooter'
import { SiteHeader } from '@/components/landing/SiteHeader'
import { SitePage } from '@/components/landing/SitePage'
import { Reveal } from '@/components/motion/Reveal'
import { Button } from '@/components/ui'
import { demoPath } from '@/config/public'
import { isLive } from '@/lib/mode'

const real = [
  ['Roads, bridges and district borders', 'From OpenStreetMap, for the whole city'],
  ['Route planning', 'Searches those roads in your browser'],
  ['The City Pulse Score and repair targets', 'Sums anyone can check, with their rules shown'],
  ['Every button', 'Reports, repairs, appeals and rules really change what everyone else in the demo sees'],
] as const
const invented = [
  ['People, reports and staff', 'All fictional, on real streets'],
  ['Water, traffic and power readings', 'Written for the demo'],
  ['AI', 'Rules in your browser, in place of Gemini. Marked in pink wherever it appears'],
  ['Past repairs and scores', 'Twelve weeks of generated jobs, counted like real ones'],
  ['Messages and sign-in codes', 'Shown on screen. Nothing is sent to a phone'],
] as const

/** What a live build can say of itself. */
const works = [
  ['Accounts, reports and photos', 'Kept on our server, and there on every device you sign in on'],
  ['Roads, bridges and district borders', 'From OpenStreetMap, for the whole city'],
  ['The City Pulse Score and repair targets', 'Sums anyone can check, with their rules shown'],
  ['Decisions by staff', 'Written to a sealed log that shows when somebody changed it'],
] as const
const missing = [
  ['City departments', 'None has joined yet, so nothing you send here reaches one'],
  ['Pumps, traffic counts and the power grid', 'Not connected. The map knows what people report'],
  ['Buttons and menus in Urdu', 'You can write in Urdu, but the screens are in English'],
] as const

const Rows = ({ title, rows }: { title: string; rows: readonly (readonly [string, string])[] }) => (
  <div>
    <h3 className="text-h2">{title}</h3>
    <dl className="mt-3 divide-y divide-line border-y border-line">{rows.map(([what, how]) => <div key={what} className="py-3.5"><dt className="text-body font-semibold">{what}</dt><dd className="mt-0.5 text-body text-ink-2">{how}</dd></div>)}</dl>
  </div>
)

const Block = ({ id, title, from, children }: { id: string; title: string; from: 'left' | 'right'; children: ReactNode }) => (
  <section id={id} aria-label={title} tabIndex={-1} className="border-t border-line py-14 outline-none sm:py-16">
    <Reveal from={from}><h2 className="text-h1">{title}</h2></Reveal>
    <Reveal from="below" className="mt-5 grid gap-4 text-lead text-ink-2">{children}</Reveal>
  </section>
)

const outside = 'font-semibold text-primary underline underline-offset-3'

/** What is real, what is not, and what happens to the things people type. */
export default function AboutDemo() {
  useEffect(() => {
    document.title = isLive ? 'About · CityPulse AI' : 'About this demo · CityPulse AI'
  }, [])
  return (
    <SitePage header={<SiteHeader />}>
      <main id="main" tabIndex={-1} className="pt-18 outline-none">
        <Column className="max-w-[58rem] py-16 sm:py-24">
          <Reveal from="left"><h1 className="text-title">{isLive ? 'About CityPulse AI' : 'About this demo'}</h1></Reveal>
          <Reveal from="below"><p className="mt-5 max-w-[42rem] text-lead text-ink-2">CityPulse AI was built for a hackathon, to show what a public repair list for Karachi could be. The city does not run it, and nothing you send here reaches a department. In an emergency, call Rescue 1122.</p></Reveal>
          <div className="mt-14">
            <Block id="simulated" title={isLive ? 'What works today, and what does not yet' : 'What is real and what is made up'} from="right">
              <div className="grid gap-x-12 gap-y-10 text-ink md:grid-cols-2">{isLive ? <><Rows title="Works" rows={works} /><Rows title="Not yet" rows={missing} /></> : <><Rows title="Real" rows={real} /><Rows title="Made up" rows={invented} /></>}</div>
            </Block>
            <Block id="privacy" title="Privacy" from="left">
              {isLive ? (
                <>
                  <p>What you send is kept on our server. Anyone can read your reports, their photos and your comments. No neighbour sees your email address or your trips. Hide your name in your profile, and neighbours see only your area.</p>
                  <p>Photos are drawn again before they are kept, which removes the place and time a phone hides inside them. When Google’s Gemini is switched on, it reads reports and their photos, after phone numbers, CNICs and email addresses are taken out of the words.</p>
                </>
              ) : <p>There is no server behind this demo. Reports, photos, comments and trips stay in this browser, and only you can see them.</p>}
              <p>The street pictures on the maps come from OpenStreetMap. Like any website, it can see your internet address and which part of the map you open. Nothing else is loaded from elsewhere, and there are no trackers or advertising cookies.</p>
              <ResetDemo />
            </Block>
            <Block id="credits" title="Credits" from="right">
              <p>Roads, borders and maps © <a className={outside} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>, under the Open Database License. Maps are shown with <a className={outside} href="https://leafletjs.com" target="_blank" rel="noreferrer">Leaflet</a>, and icons are from <a className={outside} href="https://lucide.dev" target="_blank" rel="noreferrer">Lucide</a>.</p>
              <p>Set in Archivo, Public Sans and Noto Nastaliq Urdu. The street scenes are drawn in code for this project. No photo of a real person or place is used.</p>
            </Block>
          </div>
          <Reveal from="left" className="flex flex-wrap gap-3 border-t border-line pt-10"><Button asChild size="lg" icon={Play}><Link to={demoPath}>Watch the 3-minute demo</Link></Button><Button asChild size="lg" variant="secondary" trailingIcon={ArrowRight}><EnterLink to="/citizen/feed">{isLive ? 'Open the home feed' : 'Go into the demo'}</EnterLink></Button></Reveal>
        </Column>
      </main>
      <SiteFooter />
    </SitePage>
  )
}
