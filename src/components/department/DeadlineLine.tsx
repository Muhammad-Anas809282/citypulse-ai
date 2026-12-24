import { Link } from 'react-router'
import { isOpen } from '@/domain/community'
import { deadlineStep, deadlineSteps } from '@/domain/operations'
import { cn } from '@/lib/cn'
import { ReportMarker, reportLabel } from '../explorer/markers'
import { Tooltip } from '../ui'
import { useDesk } from './Desk'
import { jobPath } from './paths'
import { deadlineText } from './words'

/**
 * Every open report on one line of time, by when its target runs out. The markers are the ones on
 * the map, so their shape and colour already mean something.
 */
export function DeadlineLine() {
  const { jobs, now } = useDesk()
  const open = jobs.filter((j) => isOpen(j.report))
  return (
    <ol className="grid gap-y-5 sm:grid-cols-5">
      {deadlineSteps.map((step) => {
        const own = open.filter((j) => deadlineStep(j.report, now) === step)
        const late = step === 'late'
        return (
          <li key={step} className="flex flex-col sm:justify-end">
            <ul className="flex flex-wrap content-end items-end gap-1 max-sm:order-2 max-sm:mt-2 sm:min-h-24 sm:justify-center sm:px-2 sm:pb-3">
              {own.map((j) => (
                <li key={j.report.id}>
                  <Tooltip content={j.report.title}>
                    <Link to={jobPath(j.report.id)} aria-label={reportLabel(j.report)} className="block size-10 rounded-md transition-transform pointer-coarse:grid pointer-coarse:size-11 pointer-coarse:place-items-center duration-150 ease-out hover:scale-110 active:scale-95"><ReportMarker report={j.report} /></Link>
                  </Tooltip>
                </li>
              ))}
              {own.length === 0 && <li className="text-small text-ink-3">None</li>}
            </ul>
            <div className={cn('border-t-3 pt-2 sm:text-center', late ? 'border-critical' : 'border-line-strong/50')}>
              <p className={cn('text-small font-semibold', late ? 'text-critical-ink' : 'text-ink-2')}>{deadlineText[step]}</p>
              <p className="tabular text-small text-ink-3">{own.length}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
