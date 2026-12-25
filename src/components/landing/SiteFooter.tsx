import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { aboutPath, demoPath, siteNav } from '@/config/public'
import { isLive } from '@/lib/mode'
import { HeartbeatSwitch } from '../brand/HeartbeatSwitch'
import { Logo } from '../brand/Logo'
import { staffSignInPath } from '../department/paths'
import { wizardPath } from '../report/paths'
import { ThemeSwitch } from '../shell/ThemeSwitch'
import { Column, EnterLink, SectionLink } from './parts'

const link = 'inline-flex min-h-9 items-center rounded-sm pointer-coarse:min-h-11 text-body text-ink-2 underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:text-ink hover:decoration-pulse'

const List = ({ title, children }: { title: string; children: ReactNode }) => <nav aria-label={title}><h2 className="font-sans text-body font-semibold [font-stretch:100%]">{title}</h2><ul className="mt-2.5 grid">{children}</ul></nav>

export function SiteFooter() {
  return (
    <footer data-theme="dark" className="bg-harbour-deep text-ink">
      <Column className="py-14 sm:py-16">
        <div className="grid grid-cols-2 gap-x-8 gap-y-11 md:grid-cols-4 lg:grid-cols-[minmax(0,1.7fr)_repeat(4,minmax(0,1fr))]">
          <div className="col-span-2 md:col-span-4 lg:col-span-1">
            <Logo tone="on-dark" />
            <p className="mt-4 max-w-xs text-body text-ink-2">Karachi, reported and repaired in the open.</p>
            <p lang="ur" dir="rtl" className="mt-3 w-fit font-urdu-name text-[1.375rem] leading-[2.2] text-ink-2">سٹی پلس کراچی</p>
          </div>
          <List title="Platform">
            <li><EnterLink to={wizardPath()} className={link}>Report a problem</EnterLink></li>
            <li><EnterLink to="/citizen/feed" className={link}>Home feed</EnterLink></li>
            <li><EnterLink to="/citizen/map" className={link}>City map</EnterLink></li>
            <li><EnterLink to="/citizen/commute" className={link}>Smart commute</EnterLink></li>
          </List>
          <List title="On this site">{siteNav.filter((s) => s.id !== 'map' && s.id !== 'commute').map((s) => <li key={s.id}><SectionLink id={s.id} className={link}>{s.label}</SectionLink></li>)}</List>
          <List title="For staff">
            <li><Link to={staffSignInPath()} className={link}>Staff sign-in</Link></li>
            <li><Link to="/staff/request" className={link}>Ask for access</Link></li>
            {/* <li><Link to="/design/brand" className={link}>Design system</Link></li> */}
          </List>
          <List title={isLive ? 'About' : 'This demo'}>
            <li><Link to={demoPath} className={link}>Guided demo</Link></li>
            <li><Link to={aboutPath} className={link}>{isLive ? 'About CityPulse AI' : 'About'}</Link></li>
            <li><SectionLink page={aboutPath} id="simulated" className={link}>{isLive ? 'What works today' : 'What is simulated'}</SectionLink></li>
            <li><SectionLink page={aboutPath} id="privacy" className={link}>Privacy</SectionLink></li>
            <li><SectionLink page={aboutPath} id="credits" className={link}>Credits</SectionLink></li>
          </List>
        </div>
        <div className="mt-14 flex flex-wrap items-center justify-between gap-x-8 gap-y-5 border-t border-vein pt-7 text-small text-ink-3">
          <p className="max-w-2xl">© 2026 CityPulse AI. {isLive ? 'Built for a hackathon' : 'A hackathon demonstration'}, not run by any Karachi department. Roads and maps from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="text-ink-2 underline underline-offset-3 hover:text-ink">OpenStreetMap contributors</a>.</p>
          <div className="flex items-center gap-1"><HeartbeatSwitch /><ThemeSwitch /></div>
        </div>
      </Column>
    </footer>
  )
}
