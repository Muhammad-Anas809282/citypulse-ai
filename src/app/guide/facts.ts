import { cast, storyReport } from '@/data/story'
import { draftKey } from '@/domain/reporting'
import { storyFigures, type StoryFacts, type StoryFigures } from '@/domain/story'
import type { Report } from '@/domain/types'
import { useCity } from '@/store/city'
import { useCommunity } from '@/store/community'
import { officialNow } from '@/store/directory'
import { useDraft } from '@/store/draft'
import { useGuide } from '@/store/guide'
import { useOperations } from '@/store/operations'
import { useSession, viewerIdOf } from '@/store/session'
import { useTrip } from '@/store/trip'

/** The report the story made: Ayesha's own, sent since the story began. */
export const storyReportNow = (): Report | null =>
  useCommunity.getState().reports.find((r) => r.authorId === cast.citizen && r.createdAt >= useGuide.getState().startedAt) ?? null

/** Reads everything the results are judged by, as it is at this moment. */
export function factsNow(): StoryFacts {
  const report = storyReportNow()
  const draft = useDraft.getState()
  const { similarId, figures } = useGuide.getState()
  return {
    citizenId: viewerIdOf(useSession.getState()),
    desk: officialNow()?.departmentId ?? null,
    draft,
    triage: draft.checkedKey === draftKey(draft) ? draft.triage : null,
    report,
    order: report ? (useOperations.getState().orders[report.id] ?? null) : null,
    notifications: useCommunity.getState().notifications.filter((n) => n.recipientId === cast.citizen),
    plan: useTrip.getState().plan,
    similarId,
    figures,
  }
}

export function figuresNow(): StoryFigures {
  const { signals, districts } = useCity.getState()
  return storyFigures(useCommunity.getState().reports, signals, districts, storyReport.position, Date.now())
}
