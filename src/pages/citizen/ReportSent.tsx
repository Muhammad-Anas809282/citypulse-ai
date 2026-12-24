import { ArrowRight, Copy, Map, Plus, Share2 } from 'lucide-react'
import { motion } from 'motion/react'
import { Link, Navigate, useParams } from 'react-router'
import { CommunityGate, reportPath } from '@/components/community/parts'
import { mapPath } from '@/components/explorer/paths'
import { sentPath, trackPath, wizardPath } from '@/components/report/paths'
import { Timeline } from '@/components/report/Timeline'
import { Button, Card, DemoTag, IconButton, Tooltip } from '@/components/ui'
import { isHeld } from '@/domain/community'
import type { Report } from '@/domain/types'
import { copyText } from '@/lib/clipboard'
import { ease } from '@/lib/motion'
import { useCommunity } from '@/store/community'
import { useDepartment } from '@/store/directory'
import { useViewerId } from '@/store/session'

const draw = { duration: 0.7, ease: [0.77, 0, 0.175, 1] } as const

/** The status ring closes for the first time, and one pulse leaves it. */
const SentMark = () => (
  <svg viewBox="0 0 120 120" aria-hidden className="mx-auto size-28 overflow-visible" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <motion.circle cx={60} cy={60} r={44} className="stroke-primary" strokeWidth={2} initial={{ scale: 1, opacity: 0 }} animate={{ scale: 1.5, opacity: [0, 0.5, 0] }} transition={{ duration: 1.1, delay: 0.65, ease: 'easeOut' }} />
    <circle cx={60} cy={60} r={44} className="stroke-primary-soft" strokeWidth={8} />
    <motion.circle cx={60} cy={60} r={44} className="stroke-primary" strokeWidth={8} transform="rotate(-90 60 60)" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={draw} />
    <motion.path d="M42 61l12.5 12.5L79 48" className="stroke-primary" strokeWidth={8} initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ duration: 0.35, delay: 0.55, ease: ease.out, opacity: { duration: 0.01, delay: 0.55 } }} />
  </svg>
)

function Sent({ report }: { report: Report }) {
  const department = useDepartment(report.departmentId)
  const link = window.location.origin + reportPath(report.id)
  const share = async () => {
    if (!navigator.share) return copyText(link, 'the link')
    // Closing the share sheet rejects. That is a choice, not an error.
    await navigator.share({ title: report.title, url: link }).catch(() => undefined)
  }
  return (
    <div className="mx-auto max-w-2xl">
      <header className="pt-4 pb-8 text-center">
        <SentMark />
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.4, ease: ease.out }}>
          <h1 className="mt-5 text-h1">{isHeld(report) ? 'Sent. A moderator reads it first.' : `Sent. ${department?.shortName} is next.`}</h1>
          <p className="mx-auto mt-2 max-w-md text-[1.0625rem] leading-relaxed text-ink-2">{report.title}</p>
          <p className="mt-3 inline-flex items-center gap-1 rounded-md bg-sunken pl-3.5 font-semibold"><span className="tabular">{report.id}</span><Tooltip content="Copy the report number"><IconButton icon={Copy} label="Copy the report number" size="sm" onClick={() => copyText(report.id, 'the report number')} /></Tooltip></p>
        </motion.div>
      </header>
      <Card className="sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2"><h2 className="text-h2">What happens now</h2><DemoTag>Simulated updates</DemoTag></div>
        <Timeline report={report} />
      </Card>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button asChild trailingIcon={ArrowRight}><Link to={trackPath(report.id)}>Track this report</Link></Button>
        <Button asChild variant="secondary" icon={Map}><Link to={mapPath(report.id)}>See it on the map</Link></Button>
        <Button variant="secondary" icon={Share2} onClick={share}>Share</Button>
        <Button asChild variant="ghost" icon={Plus}><Link to={wizardPath()}>Report something else</Link></Button>
      </div>
      <p className="mt-4 text-center text-small text-ink-3">Neighbours who share it add their confirmations, which moves it up the list.</p>
    </div>
  )
}

export default function ReportSent() {
  const { id = '' } = useParams()
  const viewerId = useViewerId()
  const report = useCommunity((s) => s.reports.find((r) => r.id === id))
  return <CommunityGate>{report && report.authorId === viewerId ? <Sent key={sentPath(id)} report={report} /> : <Navigate to="/citizen/reports" replace />}</CommunityGate>
}
