import { FilterX, MapPinOff, Maximize } from 'lucide-react'
import type { LatLngBounds } from 'leaflet'
import { useEffect, useState } from 'react'
import { activeFilters } from '@/domain/explorer'
import { statusMeta } from '@/domain/report'
import { TimeAgo } from '../community/parts'
import { Button, categoryIcon, EmptyState } from '../ui'
import { useExplorer } from './Explorer'
import { PlaceRow } from './rows'

const PAGE = 12

/** The part of the city on screen, updated when the map stops moving. */
function useBounds(): LatLngBounds | null {
  const { map } = useExplorer()
  const [bounds, setBounds] = useState<LatLngBounds | null>(null)
  useEffect(() => {
    if (!map) return
    const update = () => setBounds(map.getBounds())
    update()
    map.on('moveend resize', update)
    return () => {
      map.off('moveend resize', update)
    }
  }, [map])
  return bounds
}

export function ReportsPanel() {
  const { shown, view, select, look, clearFilters } = useExplorer()
  const bounds = useBounds()
  const [limit, setLimit] = useState(PAGE)
  const inView = bounds ? shown.filter((r) => bounds.contains(r.position)) : shown
  const elsewhere = shown.length - inView.length
  const showAll = () => look(shown.map((r) => r.position), 14)
  if (!shown.length) {
    return <EmptyState icon={FilterX} title="No reports match" action={activeFilters(view.filter).length > 0 && <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}>Try fewer filters.</EmptyState>
  }
  if (!inView.length) {
    return <EmptyState icon={MapPinOff} title="No reports on this part of the map" action={<Button variant="secondary" icon={Maximize} onClick={showAll}>Show all {shown.length}</Button>}>Move the map, or zoom out.</EmptyState>
  }
  return (
    <div>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p role="status" className="text-body text-ink-2"><strong className="tabular text-ink">{inView.length}</strong> on the map{elsewhere > 0 && `, ${elsewhere} outside it`}</p>
        {elsewhere > 0 && <Button variant="ghost" size="sm" icon={Maximize} onClick={showAll}>Show all</Button>}
      </div>
      <ul className="-mx-2 mt-1">
        {inView.slice(0, limit).map((r) => (
          <PlaceRow
            key={r.id}
            level={r.severity}
            title={r.title}
            icon={categoryIcon[r.category]}
            detail={<>{r.area}, <TimeAgo at={r.createdAt} className="lowercase" />. {statusMeta[r.status].label}, {r.confirmCount} confirmed</>}
            selected={view.selection?.kind === 'report' && view.selection.id === r.id}
            onPress={() => select({ kind: 'report', id: r.id }, [r.position])}
          />
        ))}
      </ul>
      {inView.length > limit && <Button variant="secondary" size="sm" onClick={() => setLimit(limit + PAGE)} className="mt-2 w-full">Show {Math.min(PAGE, inView.length - limit)} more</Button>}
    </div>
  )
}
