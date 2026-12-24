import { Map, TrafficCone, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { mayCloseRoads } from '@/config/work'
import type { RoadBeside } from '@/data/routing/beside'
import type { RoadSignal } from '@/domain/city'
import { isOpen } from '@/domain/community'
import { noticeIdFor, useNotices } from '@/store/notices'
import { toast } from '@/store/toast'
import { signalPath } from '../explorer/paths'
import { Button, Card, CardHeader, ChipGroup, Segmented } from '../ui'
import { useDesk, type Job } from './Desk'

const untils = ['Tonight', 'Tomorrow evening', 'In three days'] as const
type Hazard = Extract<RoadSignal['hazard'], 'works' | 'closed'>
const hazards: { value: Hazard; label: string }[] = [{ value: 'works', label: 'One lane' }, { value: 'closed', label: 'Whole road' }]

/** Tells drivers that work blocks a road. The city map, route planner and commute alerts use it at once. */
export function RoadNotice({ job }: { job: Job }) {
  const { report } = job
  const { department } = useDesk()
  const { items, put, remove } = useNotices()
  const [road, setRoad] = useState<RoadBeside | null>(null)
  const [hazard, setHazard] = useState<Hazard>('works')
  const [until, setUntil] = useState<(typeof untils)[number]>('Tonight')
  const id = noticeIdFor(report.id)
  const notice = items.find((n) => n.id === id)
  const wanted = isOpen(report) && mayCloseRoads.includes(department.id)
  const [lat, lng] = report.position

  useEffect(() => {
    if (!wanted) return
    let active = true
    // The road network is large, so it only loads for work that could block a road.
    void import('@/data/routing/beside').then(({ roadBeside }) => active && setRoad(roadBeside([lat, lng])))
    return () => {
      active = false
    }
  }, [wanted, lat, lng])

  if (!wanted || (!road && !notice)) return null
  const publish = () => {
    if (!road) return
    put({
      id, kind: 'road', hazard, shut: hazard === 'closed', until, area: report.area, at: report.position, path: road.path, updatedAt: Date.now(), reportIds: [report.id],
      title: `${road.name}, ${hazard === 'closed' ? 'closed' : 'one lane closed'} for repairs`,
      note: `${department.shortName} is working here on “${report.title}”.`,
    })
    toast.success('Drivers have been told', `${road.name} now shows on the city map${hazard === 'closed' ? ', and planned routes go around it' : ', and planned routes allow for it'}.`)
  }
  return (
    <Card>
      <CardHeader title="Tell drivers" description={notice ? undefined : `This work is beside ${road?.name}. Will it block the road?`} className="mb-3" />
      {notice ? (
        <>
          <p className="flex items-start gap-2.5 text-body"><TrafficCone size={18} aria-hidden className="mt-0.5 shrink-0 text-ink-3" /><span><span className="font-semibold">{notice.title}</span><br /><span className="text-ink-2">Until: {notice.until.toLowerCase()}. It comes down by itself when the work is done.</span></span></p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild size="sm" variant="secondary" icon={Map}><Link to={signalPath(notice)}>See it on the map</Link></Button>
            <Button size="sm" variant="ghost" icon={Trash2} onClick={() => { remove(id); toast.info('Notice taken down', undefined, { label: 'Undo', onClick: () => put(notice) }) }}>Take it down</Button>
          </div>
        </>
      ) : (
        <div className="grid gap-4">
          <div><p className="mb-1.5 text-small font-semibold">What is blocked</p><Segmented label="What is blocked" options={hazards} value={hazard} onValueChange={setHazard} /></div>
          <div><p className="mb-1.5 text-small font-semibold">Until</p><ChipGroup single label="Until" options={untils.map((u) => ({ value: u, label: u }))} value={[until]} onValueChange={([u]) => u && setUntil(u)} /></div>
          <Button variant="secondary" icon={TrafficCone} onClick={publish}>Put up a notice</Button>
        </div>
      )}
    </Card>
  )
}
