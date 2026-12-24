import { ArrowRight, FilePlus2, ListFilter, Route, Sparkles } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { can } from '@/domain/access'
import { districtName, FORECAST_HOURS, levelOf, type CitySignal, type Zone } from '@/domain/city'
import { isOpen } from '@/domain/community'
import { isLate } from '@/domain/explorer'
import { middleOf } from '@/domain/geo'
import { byDistrict } from '@/domain/pulse'
import { targetState } from '@/domain/report'
import type { Report } from '@/domain/types'
import { duration } from '@/lib/time'
import { useCategory, useDepartment } from '@/store/directory'
import { draftStarted, useDraft } from '@/store/draft'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { aroundPath } from '../commute/paths'
import { reportPath, TimeAgo } from '../community/parts'
import { ConfirmButton } from '../community/ReportActions'
import { MapPopup } from '../map/MapPopup'
import { MediaImage } from '../media/MediaImage'
import { wizardPath } from '../report/paths'
import { AiTag, Button, CategoryIcon, DemoTag, SeverityBadge, StatusBadge } from '../ui'
import { signalFacts, signalIcon, signalName } from './describe'
import { useExplorer } from './Explorer'
import { liftOf } from './MapLayers'

function ReportPopup({ report }: { report: Report }) {
  const { now } = useExplorer()
  const category = useCategory(report.category)
  const department = useDepartment(report.departmentId)
  const target = targetState(report, now)
  const cover = report.media[0]
  return (
    <>
      {cover ? <div className="h-20 sm:h-28"><MediaImage media={cover} /></div> : <div className="p-4 pb-0"><CategoryIcon id={report.category} /></div>}
      <div className="p-4 pt-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><SeverityBadge level={report.severity} /><StatusBadge status={report.status} /></div>
        <h2 className="mt-2 text-h3">{report.title}</h2>
        <p className="mt-1 text-small text-ink-2">{report.place}, {report.area}. <TimeAgo at={report.createdAt} /></p>
        <p className="mt-1 text-small text-ink-3">
          {category?.label}, with {department?.shortName}
          {isOpen(report) && target.kind === 'late' && <span className="font-semibold text-critical-ink">. {duration(target.by)} past target</span>}
        </p>
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <ConfirmButton report={report} size="sm" />
          <Button asChild size="sm" trailingIcon={ArrowRight}><Link to={reportPath(report.id)}>Open report</Link></Button>
        </div>
      </div>
    </>
  )
}

/** Starts a report at this place, unless one is already being written. */
function useReportHere() {
  const navigate = useNavigate()
  return (signal: CitySignal) => {
    const draft = useDraft.getState()
    if (draftStarted(draft)) toast.info('You have a report in progress', 'We opened it and left its location as it was.')
    else {
      draft.update({ position: signal.at, area: signal.area, place: '' })
      toast.info('We took the location from the map', `${signal.area}. You can move it in the next step.`)
    }
    void navigate(wizardPath())
  }
}

function SignalPopup({ signal }: { signal: CitySignal }) {
  const { reports, now, view, select } = useExplorer()
  const role = useSession((s) => s.role)
  const reportHere = useReportHere()
  const Icon = signalIcon[signal.kind]
  const linked = reports.filter((r) => signal.reportIds.includes(r.id) && isOpen(r))
  const forecast = view.when === 'soon' && (signal.kind === 'flood' || signal.kind === 'traffic')
  return (
    <div className="p-4">
      <div className="flex min-h-9 items-center gap-2 pr-10 text-small font-semibold text-ink-2"><Icon size={17} aria-hidden />{signalName[signal.kind]}</div>
      <h2 className="mt-1 text-h3">{signal.title}</h2>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <SeverityBadge level={levelOf(signal, view.when)} />
        {forecast && <span className="text-small text-ink-2">in {FORECAST_HOURS} hours</span>}
      </div>
      <dl className="mt-3 grid gap-1 text-body">
        {signalFacts(signal, now).map((f) => (
          <div key={f.label} className="flex items-baseline justify-between gap-4">
            <dt className="flex items-center gap-1 text-ink-3">{f.forecast && <Sparkles size={13} aria-label="Forecast" className="text-ai" />}{f.label}</dt>
            <dd className="text-right font-semibold">{f.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-small text-ink-2">{signal.note}</p>
      {linked.length > 0 && (
        <ul className="mt-3 border-t border-line pt-2">
          {linked.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => select({ kind: 'report', id: r.id })} className="group flex min-h-9 w-full items-center gap-2 rounded-sm text-left text-small font-semibold hover:text-primary">
                <CategoryIcon id={r.category} size="sm" /><span className="min-w-0 flex-1 leading-snug">{r.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
        {can(role, 'commute.plan') && (signal.kind === 'flood' || signal.kind === 'traffic' || signal.kind === 'road') && <Button asChild size="sm" icon={Route}><Link to={aroundPath(signal.id)}>Plan a trip around it</Link></Button>}
        {can(role, 'report.create') && <Button variant="secondary" size="sm" icon={FilePlus2} onClick={() => reportHere(signal)}>Report what you see here</Button>}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-small text-ink-3">
        <DemoTag />{(signal.kind === 'flood' || signal.kind === 'traffic') && <AiTag>Simulated forecast</AiTag>}
        <span>Read <TimeAgo at={signal.updatedAt} className="lowercase" /></span>
      </div>
    </div>
  )
}

function ZonePopup({ zone }: { zone: Zone }) {
  const { reports, districts, now, view, change, toggleLayer } = useExplorer()
  const department = useDepartment(zone.departmentId)
  const members = districts.filter((d) => zone.districts.includes(d.id))
  const inside = byDistrict(reports.filter((r) => r.departmentId === zone.departmentId && isOpen(r)), (r) => r.position, districts)
  const open = members.flatMap((d) => inside(d.id))
  const late = open.filter((r) => isLate(r, now)).length
  return (
    <div className="p-4">
      <p className="flex min-h-9 items-center pr-10 text-small font-semibold text-ink-2">{department?.name}</p>
      <h2 className="mt-1 text-h3">{zone.name}</h2>
      <p className="mt-1 text-small text-ink-2">Covers {members.map(districtName).join(', ')}.</p>
      <dl className="mt-3 grid gap-1 text-body">
        <div className="flex justify-between gap-4"><dt className="text-ink-3">Open reports</dt><dd className="font-semibold">{open.length}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-ink-3">Past target</dt><dd className="font-semibold">{late}</dd></div>
      </dl>
      <p className="mt-3 text-small text-ink-2">{department?.remit}</p>
      <Button
        variant="secondary"
        size="sm"
        icon={ListFilter}
        className="mt-3"
        onClick={() => {
          toggleLayer('reports', true)
          change({ filter: { ...view.filter, department: zone.departmentId }, selection: null })
        }}
      >
        Show only {department?.shortName} reports
      </Button>
      <div className="mt-3"><DemoTag>Demo boundary</DemoTag></div>
    </div>
  )
}

/** Details of whatever is selected, pinned to its place. Districts open in the side panel instead. */
export function SelectionPopup() {
  const { selected, select, view, districts } = useExplorer()
  const close = () => select(null)
  if (selected?.kind === 'report') {
    return <MapPopup key={selected.report.id} at={selected.report.position} lift={26} label={selected.report.title} onClose={close}><ReportPopup report={selected.report} /></MapPopup>
  }
  if (selected?.kind === 'signal') {
    return <MapPopup key={selected.signal.id} at={selected.signal.at} lift={liftOf(selected.signal, view.layers) + 16} label={selected.signal.title} onClose={close}><SignalPopup signal={selected.signal} /></MapPopup>
  }
  if (selected?.kind === 'zone') {
    const labels = districts.filter((d) => selected.zone.districts.includes(d.id)).map((d) => d.label)
    return <MapPopup key={selected.zone.id} at={middleOf(labels)} lift={16} label={selected.zone.name} onClose={close}><ZonePopup zone={selected.zone} /></MapPopup>
  }
  return null
}
