import type { ClientSession } from 'mongodb'
import { z } from 'zod'
import { mayCloseRoads } from '@/config/work'
import type { RoadSignal } from '@/domain/city'
import { isOpen } from '@/domain/community'
import { distance, distanceToLine, inKarachi, type LatLng } from '@/domain/geo'
import { room, type Deps } from '../../core/deps'
import type { NoticeDoc } from '../../core/docs'
import { refuse } from '../../core/errors'
import { nameOf, ownReport, publicProblem, type Desk } from './own'

export const RoadNotice = z.strictObject({
  hazard: z.enum(['works', 'closed']),
  until: z.string().trim().min(1).max(40),
  /** The road's name. The rest of the words are the server's. */
  road: z.string().trim().min(1).max(80),
  path: z.array(z.tuple([z.number(), z.number()])).min(2).max(400),
})

/** Work further from a road than this does not block it. The website offers roads within 160 metres, measured to a slightly different line. */
const BESIDE = 250
/** The longest stretch of one road the website offers reaches 4.7 km from the work, so a point further away than this is a mistake. */
const FAR = 8000

/** The website looks notices up by this id. */
const idFor = (reportId: string) => `notice-${reportId}`
type Later = (then: () => void | Promise<void>) => void
const cityChanged = (deps: Deps, later: Later) => later(() => deps.publish(room.everyone, { type: 'changed', what: 'city' }))

/** Tells drivers that work blocks a road, or changes what they were told. */
export const putNotice = (deps: Deps, desk: Desk, reportId: string, { hazard, until, road, path }: z.output<typeof RoadNotice>): Promise<{ notice: RoadSignal }> =>
  deps.together(async (session, later) => {
    if (!mayCloseRoads.includes(desk.departmentId)) throw refuse.forbidden('Your department does not close roads.')
    const report = await ownReport(deps, desk, reportId, session)
    if (!isOpen(report)) throw refuse.conflict('This report is closed, so nobody works there any more.')
    const wrong = publicProblem(`${road} ${until}`)
    if (wrong) throw refuse.invalid(wrong)
    const line: LatLng[] = path
    if (!line.every(inKarachi) || distanceToLine(report.position, line) > BESIDE || line.some((p) => distance(p, report.position) > FAR)) throw refuse.invalid('That road is not beside this report.', { path: 'Too far from the report.' })
    // Touching the report makes this wait its turn with a move, so a notice can never go up on work that is just being closed.
    await deps.on('reports').updateOne({ _id: reportId }, { $inc: { version: 1 } }, { session })
    const { _id, ...notice }: NoticeDoc = {
      _id: idFor(reportId), kind: 'road', hazard, shut: hazard === 'closed', until, area: report.area, at: report.position, path: line, updatedAt: deps.now(), reportIds: [reportId],
      title: `${road}, ${hazard === 'closed' ? 'closed' : 'one lane closed'} for repairs`,
      note: `${(await nameOf(deps, session))(desk.departmentId)} is working here on “${report.title}”.`,
      departmentId: desk.departmentId, takenDownAt: null,
    }
    await deps.on('roadNotices').replaceOne({ _id }, notice, { upsert: true, session })
    cityChanged(deps, later)
    const { departmentId: _d, takenDownAt: _t, ...shown } = notice
    return { notice: { id: _id, ...shown } }
  })

/** Takes a report's notice down, if one is up. */
export async function dropNotice(deps: Deps, session: ClientSession, later: Later, reportId: string): Promise<void> {
  const { modifiedCount } = await deps.on('roadNotices').updateOne({ _id: idFor(reportId), takenDownAt: null }, { $set: { takenDownAt: deps.now() } }, { session })
  if (modifiedCount) cityChanged(deps, later)
}

export const takeDownNotice = (deps: Deps, desk: Desk, reportId: string): Promise<void> =>
  deps.together(async (session, later) => {
    await ownReport(deps, desk, reportId, session)
    await dropNotice(deps, session, later, reportId)
  })
