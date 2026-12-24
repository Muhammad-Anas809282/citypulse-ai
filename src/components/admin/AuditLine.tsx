import { Link } from 'react-router'
import type { AuditEntry, AuditTarget } from '@/domain/audit'
import { reportPath, TimeAgo } from '../community/parts'
import { citizenPath, departmentPath } from './paths'
import { areaText } from './words'

const pathOf: Record<AuditTarget['kind'], (id: string) => string> = {
  report: reportPath,
  citizen: citizenPath,
  department: departmentPath,
  staff: () => '/admin/verification?tab=staff',
  rules: () => '/admin/rules',
  zones: (id) => `/admin/jurisdictions?department=${id}`,
  settings: () => '/admin/settings',
}

/** One thing somebody did. `brief` leaves out the reason and what changed. */
export function AuditLine({ entry, brief }: { entry: AuditEntry; brief?: boolean }) {
  const { icon: Icon, label } = areaText[entry.area]
  const { target } = entry
  return (
    <div className="flex gap-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-md bg-sunken text-ink-2"><Icon size={16} aria-label={label} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-body leading-snug"><span className="font-semibold">{entry.action}</span>{target && target.label !== entry.actor && <>. <Link to={pathOf[target.kind](target.id)} className="rounded-sm text-ink-2 underline decoration-line-strong underline-offset-3 hover:text-primary">{target.label}</Link></>}</p>
        <p className="mt-0.5 text-small text-ink-3">{entry.actor}, <TimeAgo at={entry.at} className="lowercase" /></p>
        {!brief && entry.note && <p className="mt-1.5 max-w-prose text-body text-ink-2">{entry.note}</p>}
        {!brief && entry.changes && (
          <dl className="mt-2 grid max-w-prose gap-1 text-small">
            {entry.changes.map((c) => <div key={c.label} className="flex flex-wrap gap-x-2"><dt className="font-semibold text-ink-2">{c.label}</dt><dd className="text-ink-2"><s className="text-ink-3">{c.before || 'Nothing'}</s> <span className="sr-only">became</span> {c.after || 'Nothing'}</dd></div>)}
          </dl>
        )}
      </div>
    </div>
  )
}
