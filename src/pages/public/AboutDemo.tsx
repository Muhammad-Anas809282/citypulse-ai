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
    document.title = 'About this demo · CityPulse AI'
  }, [])
  return (
    <SitePage header={<SiteHeader />}>
      <main id="main" tabIndex={-1} className="pt-18 outline-none">
        <Column className="max-w-[58rem] py-16 sm:py-24">
          <Reveal from="left"><h1 className="text-title">About this demo</h1></Reveal>
          <Reveal from="below"><p className="mt-5 max-w-[42rem] text-lead text-ink-2">CityPulse AI was built for a hackathon, to show what a public repair list for Karachi could be. The city does not run it, and nothing you send here reaches a department. In an emergency, call Rescue 1122.</p></Reveal>
          <div className="mt-14">
            <Block id="simulated" title="What is real and what is made up" from="right">
              <div className="grid gap-x-12 gap-y-10 text-ink md:grid-cols-2"><Rows title="Real" rows={real} /><Rows title="Made up" rows={invented} /></div>
            </Block>
            <Block id="privacy" title="Privacy" from="left">
              <p>There is no server behind this demo. Reports, photos, comments and trips stay in this browser, and only you can see them.</p>
              <p>The street pictures on the maps come from OpenStreetMap. Like any website, it can see your internet address and which part of the map you open. Nothing else is loaded from elsewhere, and there are no trackers or advertising cookies.</p>
              <ResetDemo />
            </Block>
            <Block id="credits" title="Credits" from="right">
              <p>Roads, borders and maps © <a className={outside} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>, under the Open Database License. Maps are shown with <a className={outside} href="https://leafletjs.com" target="_blank" rel="noreferrer">Leaflet</a>, and icons are from <a className={outside} href="https://lucide.dev" target="_blank" rel="noreferrer">Lucide</a>.</p>
              <p>Set in Archivo, Public Sans and Noto Nastaliq Urdu. The street scenes are drawn in code for this project. No photo of a real person or place is used.</p>
            </Block>
          </div>
          <Reveal from="left" className="flex flex-wrap gap-3 border-t border-line pt-10"><Button asChild size="lg" icon={Play}><Link to={demoPath}>Watch the 3-minute demo</Link></Button><Button asChild size="lg" variant="secondary" trailingIcon={ArrowRight}><EnterLink to="/citizen/feed">Go into the demo</EnterLink></Button></Reveal>
        </Column>
      </main>
      <SiteFooter />
    </SitePage>
  )
}
