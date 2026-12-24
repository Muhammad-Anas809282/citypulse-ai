import { FileText, MessageCircle, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { citizenActivity } from '@/domain/community'
import type { Citizen, Report } from '@/domain/types'
import { useCommunity, usePublicReports } from '@/store/community'
import { Reveal } from '../motion/Reveal'
import { wizardPath } from '../report/paths'
import { Avatar, Badge, Button, Card, DemoTag, EmptyState, Tabs } from '../ui'
import { IncidentRow } from './IncidentRow'
import { reportPath, TimeAgo } from './parts'
import { UserText } from './UserText'

const since = (at: number) => new Date(at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })

const Rows = ({ reports }: { reports: Report[] }) => <ul className="-mt-4 divide-y divide-line">{reports.map((r) => <li key={r.id}><IncidentRow report={r} /></li>)}</ul>

/** One person's civic record. Used for your own profile and for neighbours. */
export function ProfileView({ citizen, own, actions, children }: { citizen: Citizen; own?: boolean; actions?: ReactNode; children?: ReactNode }) {
  const { comments, engagement } = useCommunity()
  const reports = usePublicReports()
  const activity = citizenActivity(citizen.id, { reports, comments, engagement })
  const first = citizen.name.split(' ')[0]
  const stats = [
    { label: 'Reported', value: activity.reports.length },
    { label: 'Fixed', value: activity.fixed },
    { label: 'Confirmed', value: activity.confirmed.length },
    { label: 'Comments', value: activity.comments.length },
  ]
  return (
    <div className="mx-auto max-w-3xl">
      <Reveal from="above">
        <Card className="sm:p-7">
          <div className="flex flex-wrap items-start gap-x-5 gap-y-4">
            <Avatar name={citizen.name} className="size-20 text-[1.625rem]" />
            <div className="min-w-56 flex-1">
              <h1 className="text-h1">{citizen.name}</h1>
              <p className="mt-1 text-body text-ink-3">{citizen.homeArea ?? 'Karachi'}. Joined {since(citizen.joinedAt)}</p>
              {citizen.bio && <p className="mt-3 max-w-prose text-[1.0625rem] leading-relaxed text-ink-2">{citizen.bio}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {own && citizen.hideName && <Badge>Only you see your name</Badge>}
                <DemoTag>{own ? 'Demo account' : 'Fictional person'}</DemoTag>
              </div>
            </div>
            {actions}
          </div>
          <dl className="mt-6 grid grid-cols-4 gap-2 border-t border-line pt-5">
            {stats.map((s) => (
              <div key={s.label} className="flex flex-col-reverse">
                <dt className="text-small text-ink-3">{s.label}</dt>
                <dd className="display-face tabular text-h1 leading-tight">{s.value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </Reveal>
      <Reveal from="left" className="mt-5">
        <Card>
          <Tabs
            headed
            label={own ? 'Your activity' : `${first}’s activity`}
            items={[
              { value: 'reports', label: 'Reports', count: activity.reports.length, content: activity.reports.length ? <Rows reports={activity.reports} /> : <EmptyState icon={FileText} title="No reports yet" action={own && <Button asChild><Link to={wizardPath()}>Report an issue</Link></Button>}>{own ? 'A photo and a sentence are enough to send a problem to the right department.' : `${first} has not reported anything.`}</EmptyState> },
              { value: 'confirmed', label: 'Confirmed', count: activity.confirmed.length, content: activity.confirmed.length ? <Rows reports={activity.confirmed} /> : <EmptyState icon={Users} title="Nothing confirmed yet">{own ? 'Press Confirm on a report when you have seen the same problem.' : `${first} has not confirmed any reports.`}</EmptyState> },
              {
                value: 'comments', label: 'Comments', count: activity.comments.length,
                content: activity.comments.length ? (
                  <ul className="-mt-4 divide-y divide-line">
                    {activity.comments.map((c) => (
                      <li key={c.id} className="py-4">
                        <UserText className="max-w-prose text-body wrap-anywhere">{c.body}</UserText>
                        <p className="mt-1 text-small text-ink-3">On <Link to={`${reportPath(c.reportId)}#comments`} className="rounded-sm font-semibold text-ink-2 hover:text-primary hover:underline hover:underline-offset-3">{reports.find((r) => r.id === c.reportId)?.title}</Link>, <TimeAgo at={c.createdAt} className="lowercase" /></p>
                      </li>
                    ))}
                  </ul>
                ) : <EmptyState icon={MessageCircle} title="No comments yet">{own ? 'Add what you know to a report and it will be listed here.' : `${first} has not commented.`}</EmptyState>,
              },
            ]}
          />
        </Card>
      </Reveal>
      {children}
    </div>
  )
}
