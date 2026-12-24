import { useNavigate } from 'react-router'
import { canConfirm } from '@/domain/community'
import type { Report } from '@/domain/types'
import { copyText } from '@/lib/clipboard'
import { useCommunity, useEngagement } from '@/store/community'
import { useViewerId } from '@/store/session'
import { toast } from '@/store/toast'
import { reportPath } from './parts'
import { useAccountGate } from './useAccountGate'

/** Everything a person can do to a report, with the current state of each. */
export function useReportActions(report: Report) {
  const gate = useAccountGate()
  const toggle = useCommunity((s) => s.toggle)
  const engagement = useEngagement()
  const viewerId = useViewerId()
  const navigate = useNavigate()
  const { id } = report
  const saved = engagement.saved.includes(id)
  const followed = engagement.followed.includes(id)

  return {
    confirmed: engagement.confirmed.includes(id),
    saved,
    followed,
    mayConfirm: canConfirm(report, viewerId),
    own: report.authorId === viewerId,
    confirm: () => gate('confirm this report', () => toggle('confirm', id)),
    save: () =>
      gate('save this report', () => {
        toggle('save', id)
        if (saved) toast.info('Removed from saved', report.title, { label: 'Undo', onClick: () => toggle('save', id) })
        else toast.success('Saved', report.title, { label: 'See saved reports', onClick: () => navigate('/citizen/saved') })
      }),
    follow: () =>
      gate('follow this report', () => {
        toggle('follow', id)
        if (followed) toast.info('You stopped following this report', report.title, { label: 'Undo', onClick: () => toggle('follow', id) })
        else toast.success('Following', 'We will tell you each time this report changes.')
      }),
    copyLink: () => copyText(window.location.origin + reportPath(id), 'the link'),
  }
}
