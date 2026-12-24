import { factsNow, storyReportNow } from './facts'
import type { Stage, Target } from './stage'
import { reportPath } from '@/components/community/parts'
import { commutePath } from '@/components/commute/paths'
import { jobPath, queuePath } from '@/components/department/paths'
import { mapPath } from '@/components/explorer/paths'
import { sentPath, trackPath, wizardPath } from '@/components/report/paths'
import { checklists } from '@/config/work'
import { storyCommuteId, storyReport } from '@/data/story'
import { evidenceReady, locationReady } from '@/domain/reporting'
import type { StoryStepId } from '@/domain/story'
import type { Report, Role } from '@/domain/types'
import { useDraft } from '@/store/draft'
import { useGuide } from '@/store/guide'
import { useTrip } from '@/store/trip'

/**
 * What happens in each step. Every step first looks at what is already there and does only what is missing, so it can
 * be started again at any point, and it does not mind when the viewer has done part of it.
 */

const card = '[class*="rounded-lg"]'
const button = (name: string | RegExp, say?: string): Target => ({ role: 'button', name, say })
const heading = (name: string | RegExp, around?: string, say?: string): Target => ({ role: 'heading', name, around, say })
/** Plain text inside a pattern. */
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const titled = (report: Report) => new RegExp(literal(report.title))
const wizardAt = () => (window.location.pathname === wizardPath() ? new URLSearchParams(window.location.search).get('step') ?? 'evidence' : null)

/** Which report the later steps are about. Without one there is nothing to show. */
const made = async (s: Stage) => {
  await s.until(() => storyReportNow(), 'Ayesha’s report')
  return storyReportNow()!
}

export const script: Record<StoryStepId, (s: Stage) => Promise<void>> = {
  discover: async (s) => {
    await s.as('citizen', '/citizen/feed')
    await s.find({ role: 'item', name: /./ }, 20)
    await s.rest(3500)
    await s.point({ role: 'link', name: /Seen a problem|Finish the report/, say: '“Seen a problem? Show the city”' })
  },

  evidence: async (s) => {
    if (storyReportNow()) return
    if (wizardAt() === null) {
      if (window.location.pathname === '/citizen/feed') await s.press({ role: 'link', name: /Seen a problem|Finish the report/, say: '“Seen a problem? Show the city”' })
      else await s.as('citizen', wizardPath())
    }
    const draft = useDraft.getState
    if (!draft().media.length) await s.drop()
    // Words the guide was still writing are finished. Words of the viewer's own are left alone.
    const { body } = draft()
    if (!evidenceReady(draft()) || (body !== storyReport.body && storyReport.body.startsWith(body))) await s.type({ role: 'textbox', name: 'In your words' }, storyReport.body)
    // The place comes with the photo, as it does from a phone.
    const { area, place, position } = storyReport
    if (!locationReady(draft())) draft().update({ area, place, position })
    await s.rest(300)
    if (wizardAt() === 'evidence') await s.press(button('Continue'))
    await s.find(heading('Where is it?'))
    await s.point({ role: 'textbox', name: 'Landmark or street' })
  },

  moderate: async (s) => {
    if (storyReportNow()) return
    if (wizardAt() === 'location') await s.press(button('Check my report'))
    else if (wizardAt() !== 'check') await s.as('citizen', wizardPath('check'))
    await s.until(() => factsNow().triage, 'the AI’s answer', 20)
    await s.point({ role: 'item', name: 'No phone or CNIC numbers', around: 'ul' })
  },

  classify: async (s) => {
    if (storyReportNow()) return
    if (wizardAt() !== 'check') await s.as('citizen', wizardPath('check'))
    await s.point(heading('Suggested for you', card))
  },

  duplicates: async (s) => {
    if (storyReportNow()) return
    if (wizardAt() !== 'check') await s.as('citizen', wizardPath('check'))
    const match = factsNow().triage?.duplicates.find((d) => d.likely)
    if (match) useGuide.setState({ similarId: match.reportId })
    await s.point(heading('Is this the same problem?', card))
    await s.rest(5500)
    await s.press(button('No, mine is different'))
  },

  assign: async (s) => {
    if (!storyReportNow()) {
      if (wizardAt() === 'check') await s.press(button('See the preview'))
      else if (wizardAt() !== 'preview') await s.as('citizen', wizardPath('preview'))
      await s.find(heading('Ready to send?'))
      await s.rest(1600)
      await s.press(button('Send report'))
      await s.until(() => storyReportNow(), 'the sent report')
    }
    const report = await made(s)
    await s.until(() => window.location.pathname === sentPath(report.id) || wizardAt() === null, 'the next screen')
    if (window.location.pathname !== sentPath(report.id)) await s.as('citizen', sentPath(report.id))
    await s.point(heading(/^Sent\./, undefined, 'the confirmation'))
  },

  feed: async (s) => {
    const report = await made(s)
    await s.as('citizen', '/citizen/feed?sort=latest')
    await s.point(heading(titled(report), `article, ${card}`, 'the report in the feed'), 20)
  },

  map: async (s) => {
    const report = await made(s)
    await s.as('citizen', mapPath(report.id))
    await s.point({ role: 'popup', name: titled(report), say: 'the report on the map' }, 20)
  },

  commute: async (s) => {
    const report = await made(s)
    const trip = useTrip.getState
    const passes = () => trip().plan?.routes.find((r) => r.hazards.some((h) => h.reportId === report.id))
    if (!passes() || window.location.pathname !== '/citizen/commute') await s.as('citizen', commutePath(storyCommuteId))
    await s.until(() => passes() && trip().status === 'ready' && trip().reading, 'the new route', 25)
    await s.point({ role: 'region', name: 'AI route analysis' })
    await s.rest(4500)
    const usual = passes()!
    const best = trip().plan!.routes[0]!
    const way = (via: string[]): Target => ({ role: 'radio', name: new RegExp(literal(via.join(', then '))), say: 'the other way to school' })
    if (usual.id === best.id) return
    // Her usual way, with the manhole on it. Then back to the one she should take.
    await s.press(way(usual.via))
    await s.point({ role: 'button', name: titled(report), say: 'the manhole on her way' })
    await s.rest(3200)
    await s.press(way(best.via))
  },

  receive: async (s) => {
    const report = await made(s)
    await s.as('official', queuePath(report.id))
    await s.until(() => storyReportNow()?.status !== 'submitted', 'the finished check')
    if (storyReportNow()!.status !== 'under_review') return
    await s.point({ role: 'link', name: new RegExp(`Number \\d+\\. ${literal(report.title)}`), say: 'the report in the queue' })
    await s.rest(4200)
    // Wide screens show the reasons beside the list.
    if (window.matchMedia('(min-width: 80rem)').matches) await s.point({ role: 'text', name: 'Simulated AI score', around: '[class*="border-t"]' })
  },

  officer: async (s) => {
    const report = await made(s)
    if (factsNow().desk !== report.departmentId || window.location.pathname !== jobPath(report.id)) await s.as('official', jobPath(report.id))
    if (factsNow().order?.officerId) return
    await s.press(button(/^(Accept and send a crew|Choose an officer)$/, '“Accept and send a crew”'))
    await s.point({ role: 'radio', name: /Best match/, say: 'the best match' })
    await s.rest(3400)
    await s.press(button(/^(Accept and send|Save)$/, '“Accept and send”'))
  },

  proof: async (s) => {
    const report = await made(s)
    if (factsNow().desk !== report.departmentId || window.location.pathname !== jobPath(report.id)) await s.as('official', jobPath(report.id))
    const now = () => storyReportNow()!.status
    if (now() === 'assigned') {
      await s.press(button('Crew is on site'))
      await s.until(() => now() === 'in_progress', 'the started work')
    }
    if (now() === 'in_progress') {
      for (const { id, label } of checklists[report.category]) {
        if (!factsNow().order?.done.includes(id)) await s.press({ role: 'checkbox', name: label })
      }
      await s.press(button('Show that it is fixed'))
      await s.press(button('Use a demo photo'))
      await s.point({ role: 'text', name: 'Simulated AI check', around: '[class*="bg-ai-soft p-3"]' })
      await s.rest(2800)
      await s.press(button('Mark as fixed'))
    }
    await s.until(() => now() === 'resolved' || now() === 'confirmed', 'the finished repair')
  },

  notify: async (s) => {
    const report = await made(s)
    await s.as('citizen', '/citizen/notifications')
    await s.point({ role: 'button', name: new RegExp(`fixed.*${literal(report.title)}`), say: 'the message from KMC' })
  },

  confirm: async (s) => {
    const report = await made(s)
    const news: Target = { role: 'button', name: new RegExp(`fixed.*${literal(report.title)}`), say: 'the message from KMC' }
    if (window.location.pathname === '/citizen/notifications' && factsNow().citizenId) await s.press(news)
    else if (window.location.pathname !== trackPath(report.id) || !factsNow().citizenId) await s.as('citizen', trackPath(report.id))
    if (storyReportNow()!.status === 'confirmed') return
    await s.point(heading('Is it really fixed?', card))
    await s.rest(3400)
    await s.press(button('Yes, it is fixed'))
  },

  figures: async (s) => {
    await made(s)
    await s.as('admin', '/admin/overview')
    await s.point({ role: 'link', name: 'City Pulse Score', around: '.grid' })
  },
}

/** Where the result of a finished step can be seen again. */
export function resultOf(id: StoryStepId): { part: Role; path: string } {
  const report = storyReportNow()
  const at = (part: Role, path: (id: string) => string, without: string) => ({ part, path: report ? path(report.id) : without })
  switch (id) {
    case 'discover': return { part: 'citizen', path: '/citizen/feed' }
    case 'evidence': case 'moderate': case 'classify': case 'duplicates': return at('citizen', reportPath, wizardPath('check'))
    case 'assign': return at('citizen', sentPath, wizardPath('preview'))
    case 'feed': return { part: 'citizen', path: '/citizen/feed?sort=latest' }
    case 'map': return at('citizen', mapPath, '/citizen/map')
    case 'commute': return { part: 'citizen', path: commutePath(storyCommuteId) }
    case 'receive': case 'officer': case 'proof': return at('official', jobPath, queuePath())
    case 'notify': return { part: 'citizen', path: '/citizen/notifications' }
    case 'confirm': return at('citizen', trackPath, '/citizen/reports')
    case 'figures': return { part: 'admin', path: '/admin/overview' }
  }
}
