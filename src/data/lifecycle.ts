import type { CategoryId, Comment, DrawnMedia, MediaAsset, Report, ReportStatus, StatusActor, StatusEvent } from '@/domain/types'
import { statusPath } from '@/domain/report'

/** What a department might say at each step. Simulated, and labelled so wherever it is shown. */
export const usualNotes: Record<CategoryId, Record<'assigned' | 'in_progress' | 'resolved', string>> = {
  flooding: { assigned: 'Accepted. A suction pump has been requested from the nearest yard.', in_progress: 'The pump is running and the crew is clearing the drain mouth.', resolved: 'Water cleared and the drain is flowing again.' },
  water: { assigned: 'Accepted. The leak repair team will inspect the line first.', in_progress: 'The valve is closed and the crew is digging down to the pipe.', resolved: 'The line is repaired and supply is back.' },
  road: { assigned: 'Accepted. A barrier goes up first, then the repair is scheduled.', in_progress: 'The crew is on site. Please use the other lane.', resolved: 'Repaired, levelled and open to traffic.' },
  signal: { assigned: 'Accepted. A constable will direct traffic until the signal is back.', in_progress: 'The controller is being replaced.', resolved: 'The signal is working on all sides.' },
  waste: { assigned: 'Accepted. Added to the next collection round.', in_progress: 'A truck and crew are on site.', resolved: 'Collected, and the spot has been swept.' },
  electricity: { assigned: 'Accepted. Please stay five metres away until we have been.', in_progress: 'The feeder is off and the crew is working on the pole.', resolved: 'The damaged wire is replaced and power is back.' },
  streetlight: { assigned: 'Accepted. A bucket truck is booked for this street.', in_progress: 'The crew is replacing the lamps and checking the switch.', resolved: 'All the lights on this stretch are working.' },
  safety: { assigned: 'Accepted. The area below will be closed off first.', in_progress: 'The team is on site making it safe.', resolved: 'Made safe. Nothing is left that could fall or cause harm.' },
}

const reviewNote = (report: Pick<Report, 'triage'>) =>
  report.triage?.verdict === 'review' ? 'A person read this, because the AI was not sure it was a city problem.' : 'No private details, and enough information to act on.'

/** Who moves a report to each status. */
function actorFor(status: ReportStatus, report: Pick<Report, 'departmentId' | 'triage'>): StatusActor {
  if (status === 'submitted' || status === 'confirmed') return 'citizen'
  if (status === 'under_review') return report.triage?.verdict === 'review' ? 'moderator' : 'ai'
  return report.departmentId
}

/** Demo photos can be redrawn as fixed. A real upload cannot, so it gets no invented "after" photo. */
export function afterPhoto(media: MediaAsset[], id: string): MediaAsset[] | undefined {
  const before = media.find((m): m is DrawnMedia => m.source === undefined && !m.fixed)
  return before && [{ ...before, id: `${id}-after`, kind: 'image', framing: 'wide', light: before.light === 'rain' ? 'day' : before.light, fixed: true, alt: 'The same place after the work' }]
}

export function simulatedEvent(report: Pick<Report, 'category' | 'departmentId' | 'triage' | 'media'>, status: ReportStatus, at: number): StatusEvent {
  const id = `${status}-${at}`
  const note = status === 'under_review' ? reviewNote(report) : status === 'assigned' || status === 'in_progress' || status === 'resolved' ? usualNotes[report.category][status] : undefined
  return { id, status, at, by: actorFor(status, report), note, media: status === 'resolved' ? afterPhoto(report.media, id) : undefined }
}

/** Rebuilds a believable past for reports that existed before the timeline did. */
export function backfillHistory(report: Omit<Report, 'history'>, comments: Pick<Comment, 'reportId' | 'official' | 'createdAt' | 'body'>[], now: number): StatusEvent[] {
  const path: ReportStatus[] = report.status === 'rejected' ? ['submitted', 'under_review', 'rejected'] : statusPath.slice(0, statusPath.indexOf(report.status) + 1)
  const official = comments.filter((c) => c.reportId === report.id && c.official).sort((a, b) => b.createdAt - a.createdAt)[0]
  // The newest official comment is the department's word on its latest step.
  const spoken = official && [...path].reverse().find((s) => s === 'assigned' || s === 'in_progress' || s === 'resolved')
  const anchor = spoken ? path.indexOf(spoken) : path.length - 1
  const anchorAt = official?.createdAt ?? report.createdAt + (now - report.createdAt) * 0.7
  return path.map((status, i) => {
    const at = i <= anchor ? report.createdAt + ((anchorAt - report.createdAt) * i) / Math.max(1, anchor) : anchorAt + ((now - anchorAt) * (i - anchor)) / (path.length - anchor)
    const event = simulatedEvent(report, status, Math.round(at))
    const fixedPhoto = report.media.filter((m) => m.source === undefined && m.fixed)
    return {
      ...event,
      id: `${report.id}-${status}`,
      note: status === spoken ? official!.body : event.note,
      media: status === 'resolved' && fixedPhoto.length ? fixedPhoto : event.media,
    }
  })
}
