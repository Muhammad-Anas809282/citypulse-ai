import { Bell, Bookmark, BookmarkX, BellOff, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Link } from 'react-router'
import { AccountOnly } from '@/components/community/AccountOnly'
import { IncidentRow } from '@/components/community/IncidentRow'
import { useReportActions } from '@/components/community/useReportActions'
import { PageHeader } from '@/components/PageHeader'
import { Reveal } from '@/components/motion/Reveal'
import { Button, Card, DemoTag, EmptyState, IconButton, Tabs, Tooltip } from '@/components/ui'
import type { Report } from '@/domain/types'
import { ease } from '@/lib/motion'
import { usePublicReports, useEngagement } from '@/store/community'

function RemoveButton({ report, list }: { report: Report; list: 'saved' | 'followed' }) {
  const { save, follow } = useReportActions(report)
  const saved = list === 'saved'
  const label = saved ? 'Remove from saved' : 'Stop following'
  return <Tooltip content={label}><IconButton icon={saved ? BookmarkX : BellOff} label={`${label}: ${report.title}`} onClick={saved ? save : follow} /></Tooltip>
}

function ReportList({ list, icon, empty, hint }: { list: 'saved' | 'followed'; icon: LucideIcon; empty: string; hint: string }) {
  const ids = useEngagement()[list]
  const reports = usePublicReports()
  const rows = ids.flatMap((id) => reports.find((r) => r.id === id) ?? [])
  if (!rows.length) return <EmptyState icon={icon} title={empty} action={<Button asChild><Link to="/citizen/feed">Go to the feed</Link></Button>}>{hint}</EmptyState>
  return (
    <ul className="-mt-4 divide-y divide-line">
      <AnimatePresence initial={false}>
        {rows.map((r) => (
          <motion.li key={r.id} layout="position" exit={{ opacity: 0, x: -20, transition: { duration: 0.16 } }} transition={{ duration: 0.25, ease: ease.out }}>
            <IncidentRow report={r} action={<RemoveButton report={r} list={list} />} />
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  )
}

function SavedLists() {
  const { saved, followed } = useEngagement()
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Saved" description="Saved reports wait here. Followed reports also send you every update." aside={<DemoTag />} />
      <Reveal from="left">
        <Card>
          <Tabs
            headed
            label="Your lists"
            items={[
              { value: 'saved', label: 'Saved', count: saved.length, content: <ReportList list="saved" icon={Bookmark} empty="Nothing saved yet" hint="Press the bookmark on any report to keep it here." /> },
              { value: 'followed', label: 'Following', count: followed.length, content: <ReportList list="followed" icon={Bell} empty="You are not following anything" hint="Press the bell on a report to hear each time it changes." /> },
            ]}
          />
        </Card>
      </Reveal>
    </div>
  )
}

export default function Saved() {
  return <AccountOnly title="Sign in to keep reports" why="Save the ones you want to come back to, and follow the ones you want updates on." path="/citizen/saved">{(viewer) => <SavedLists key={viewer.id} />}</AccountOnly>
}
