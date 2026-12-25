import { useEffect } from 'react'
import { Closing } from '@/components/landing/Closing'
import { CommuteDemo } from '@/components/landing/CommuteDemo'
import { ForCitizens } from '@/components/landing/ForCitizens'
import { ForDepartments } from '@/components/landing/ForDepartments'
import { Hero } from '@/components/landing/Hero'
import { HowItWorks } from '@/components/landing/HowItWorks'
import { Impact } from '@/components/landing/Impact'
import { Introduction } from '@/components/landing/Introduction'
import { MapSection } from '@/components/landing/MapSection'
import { Questions } from '@/components/landing/Questions'
import { RightNow } from '@/components/landing/RightNow'
import { Showcases } from '@/components/landing/Showcases'
import { SiteFooter } from '@/components/landing/SiteFooter'
import { SiteHeader } from '@/components/landing/SiteHeader'
import { SitePage } from '@/components/landing/SitePage'
import { isLive } from '@/lib/mode'

export default function Landing() {
  useEffect(() => {
    document.title = 'CityPulse AI: Karachi, reported and repaired in the open'
  }, [])
  return (
    <SitePage header={<SiteHeader overNight />}>
      <main id="main" tabIndex={-1} className="outline-none">
        <Hero />
        <RightNow />
        <Introduction />
        <HowItWorks />
        <MapSection />
        <Showcases />
        <CommuteDemo />
        <ForCitizens />
        <ForDepartments />
        {/* Its twelve weeks are invented, which only the demo may show. */}
        {!isLive && <Impact />}
        <Questions />
        <Closing />
      </main>
      <SiteFooter />
    </SitePage>
  )
}
