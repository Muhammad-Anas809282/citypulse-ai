import { ArrowRight, MapPinned, Navigation, RefreshCw, RotateCcw } from 'lucide-react'
import type { Map as LeafletMap } from 'leaflet'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { CommutePanel, useCommuteChecks } from '@/components/commute/CommutePanel'
import { CommuteForm, type CommuteFormTarget } from '@/components/commute/CommuteForm'
import { HistoryPanel } from '@/components/commute/HistoryPanel'
import { JourneyView, useJourneyMinute } from '@/components/commute/JourneyView'
import { RouteList } from '@/components/commute/RouteList'
import { pickedFrom, RouteLayers, SpotPicker, type Picked } from '@/components/commute/RouteMap'
import { RouteReadingCard } from '@/components/commute/RouteReadingCard'
import { TripForm, type End } from '@/components/commute/TripForm'
import { CommunityGate } from '@/components/community/parts'
import { LevelKey, MapButtons } from '@/components/explorer/MapControls'
import { CityMap as Canvas, lookAt } from '@/components/map/CityMap'
import { MapScreen, useMapSheet } from '@/components/map/MapScreen'
import { MapScreenWaiting } from '@/components/map/MapScreenWaiting'
import { AiTag, Button, Card, DemoTag, EmptyState, Segmented, Skeleton, Tabs } from '@/components/ui'
import { modeText } from '@/config/travel'
import { placeAt } from '@/data/destinations'
import { sampleTrips } from '@/data/sampleTrips'
import { formatMinutes, pointAt, tripProblem, type Commute as SavedCommute, type RouteHazard } from '@/domain/commute'
import { distance, type LatLng } from '@/domain/geo'
import { cn } from '@/lib/cn'
import { useNow } from '@/lib/time'
import { useCity } from '@/store/city'
import { useViewer } from '@/store/community'
import { useRoads } from '@/store/roads'
import { toast } from '@/store/toast'
import { useActiveJourney, useCommutes, useTravel } from '@/store/travel'
import { useTrip } from '@/store/trip'

const HOME: LatLng[] = [[24.796, 66.965], [24.995, 67.215]]

type Tab = 'plan' | 'commutes' | 'history'
const views: { value: 'way' | 'city'; label: string }[] = [{ value: 'way', label: 'On my way' }, { value: 'city', label: 'Whole city' }]

function Samples() {
  const change = useTrip((s) => s.change)
  return (
    <section>
      <h3 className="text-h3">Not sure where to start?</h3>
      <p className="mt-0.5 text-small text-ink-2">Open one of these trips and see how the city looks along the way.</p>
      <ul className="mt-2 divide-y divide-line border-y border-line">
        {sampleTrips.map(({ id, who, icon: Icon, from, to, by }) => (
          <li key={id}>
            <button type="button" onClick={() => change({ from, to, by, leaveIn: 0 })} className="group flex min-h-14 w-full items-center gap-3 rounded-sm py-2.5 text-left">
              <Icon size={20} aria-hidden className="shrink-0 text-primary" />
              <span className="min-w-0 flex-1"><span className="block leading-snug font-semibold group-hover:text-primary">{from.name} to {to.name}</span><span className="text-small text-ink-3">{who}, {modeText[by].by}</span></span>
              <ArrowRight size={18} aria-hidden className="shrink-0 text-ink-3 transition-transform duration-200 ease-out group-hover:translate-x-0.5" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Planning() {
  return (
    <div role="status" aria-label="Looking for the best way" className="grid gap-3">
      <Skeleton className="h-32 rounded-lg" />
      <Skeleton className="h-28 rounded-lg" />
      <Skeleton className="h-28 rounded-lg" />
    </div>
  )
}

/** Pixels that keep pins clear of the view switch and the zoom buttons. */
const ROOM = { top: 104, right: 84 }

function Planner() {
  const viewer = useViewer()
  const now = useNow()
  const roads = useRoads()
  const trip = useTrip()
  const { from, to, by, leaveIn, plan, status, commuteId, change, choose, clear, openCommute, replan } = trip
  const commutes = useCommutes()
  const journey = useActiveJourney()
  const minute = useJourneyMinute(journey)
  const { cancelJourney } = useTravel()
  const [params, setParams] = useSearchParams()

  const [tab, setTab] = useState<Tab>('plan')
  const [view, setView] = useState<'way' | 'city'>('way')
  const [picked, setPicked] = useState<Picked | null>(null)
  const [asking, setAsking] = useState<End | null>(null)
  const [form, setForm] = useState<CommuteFormTarget | null>(null)
  const [map, setMap] = useState<LeafletMap | null>(null)
  const sheet = useMapSheet()
  const { setHeight, showMap } = sheet
  const panel = useRef<HTMLElement>(null)
  useCommuteChecks()

  // Plans again whenever the trip or the state of the roads changes.
  useEffect(() => {
    if (roads) void replan(roads)
  }, [roads, from, to, by, leaveIn, replan])

  const sameTrip = Boolean(journey && journey.trip.from.id === from?.id && journey.trip.to.id === to?.id)
  /** The map and the first tab follow a journey until someone starts planning something else. */
  const following = journey && (sameTrip || (!from && !to)) ? journey : null
  const routes = useMemo(() => (following ? [following.route] : (plan?.routes ?? [])), [following, plan])
  const chosen = following ? following.route : (routes.find((r) => r.id === trip.chosen) ?? routes[0] ?? null)
  const ends = following ? following.trip : { from, to }

  // Keep the chosen way in view. Before there is one, look at the places picked so far.
  const frame = chosen?.id ?? [from?.id, to?.id].filter(Boolean).join('>')
  useEffect(() => {
    if (!map || asking) return
    const points = chosen ? [...chosen.path, ...[ends.from, ends.to].flatMap((p) => (p ? [p.position] : []))] : [from, to].flatMap((p) => (p ? [p.position] : []))
    if (points.length) lookAt(map, points, { ...ROOM, closest: 15 })
  }, [map, frame, asking]) // eslint-disable-line react-hooks/exhaustive-deps

  // Setting off swaps the planner for the journey, so the view and keyboard focus go with it.
  const startedAt = following?.startedAt
  const before = useRef(startedAt)
  useEffect(() => {
    if (startedAt && startedAt !== before.current) {
      setView('way')
      setPicked(null)
      panel.current?.focus({ preventScroll: true })
      panel.current?.querySelector('[data-panel-list]')?.scrollTo({ top: 0 })
    }
    before.current = startedAt
  }, [startedAt])

  // A popup about somewhere else would only confuse a new trip.
  useEffect(() => setPicked(null), [from, to])

  const openSaved = useCallback((commute: SavedCommute) => {
    openCommute(commute)
    setTab('plan')
  }, [openCommute])

  // Links from alerts open a commute. Links from the City map open one hazard.
  const [linkedCommute, linkedHazard] = [params.get('commute'), params.get('hazard')]
  const signals = useCity((s) => s.signals)
  const link = params.toString()
  const handled = useRef('')
  useEffect(() => {
    if (!link) handled.current = ''
    // The address changes a moment after we ask, and a second run before then would start the trip over.
    if (!link || handled.current === link || (linkedHazard && !map)) return
    handled.current = link
    setParams({}, { replace: true })
    if (linkedCommute) {
      const commute = commutes.find((c) => c.id === linkedCommute)
      if (commute) openSaved(commute)
      else toast.info('We could not find that commute', 'It may have been removed. Your saved ones are under My commutes.')
    }
    const signal = signals.find((s) => s.id === linkedHazard)
    if (signal && map) {
      clear()
      setTab('plan')
      setView('city')
      setTimeout(() => { setPicked({ kind: 'signal', id: signal.id }); lookAt(map, [signal.at], { closest: 14 }) }, 0)
    }
  }, [link, linkedCommute, linkedHazard, map, commutes, signals, setParams, openSaved, clear])

  const onHazard = (h: RouteHazard) => {
    setPicked(pickedFrom(h))
    showMap()
    if (map) lookAt(map, [h.at], { closest: 14 })
  }
  const pickOnMap = (end: End) => {
    setPicked(null)
    setAsking(end)
  }
  // Details of a hazard open on the map, so the sheet makes room for them.
  useEffect(() => {
    if (picked) showMap()
  }, [picked, showMap])
  const cancelPick = useCallback(() => {
    setAsking(null)
    setHeight('half')
    panel.current?.focus({ preventScroll: true })
  }, [setHeight])
  const save = () => {
    if (!viewer || !from || !to) return
    const commute = commutes.find((c) => c.id === commuteId)
    setForm({ ownerId: viewer.id, trip: { from, to, by }, commute })
  }
  const planAgain = () => {
    setTab('plan')
    panel.current?.focus({ preventScroll: true })
  }

  const problem = from && to ? tripProblem(from, to, distance(from.position, to.position)) : null
  const planTab = following && minute !== null ? (
    <JourneyView
      journey={following}
      minute={minute}
      onHazard={onHazard}
      onReroute={() => { const at = minute > 0 ? pointAt(following.route, minute) : following.trip.from.position; cancelJourney(); change({ from: { ...placeAt(at), id: 'me', name: 'Where you are now', kind: 'me' }, to: following.trip.to, by: following.trip.by, leaveIn: 0 }) }}
      onSaved={() => { clear(); setTab('history') }}
    />
  ) : (
    <div className="grid gap-6">
      <TripForm onPickOnMap={pickOnMap} now={now} />
      {problem === 'same' ? <p role="status" className="rounded-md bg-sunken px-3 py-2.5 text-body">These two places are next to each other. Choose somewhere further away.</p>
        : status === 'error' ? <EmptyState icon={RefreshCw} title="We could not plan this trip" action={<Button onClick={() => roads && void replan(roads)}>Try again</Button>}>Something went wrong on our side. Your places are still here.</EmptyState>
        : !from && !to ? <Samples />
        : !from || !to ? <p className="text-body text-ink-2">{from ? 'Now choose where you are going.' : 'Now choose where you start.'}</p>
        : !plan ? <Planning />
        : (
          <div aria-busy={status === 'planning'} className={cn('grid gap-6 transition-opacity duration-150', status === 'planning' && 'opacity-60')}>
            <RouteReadingCard />
            {chosen && <RouteList plan={plan} chosenId={chosen.id} onHazard={onHazard} onSave={save} />}
          </div>
        )}
      <footer className="border-t border-line pt-4 text-small text-ink-3">
        {(from || to) && <Button variant="ghost" size="sm" icon={RotateCcw} className="-mt-1 mb-2 -ml-3" onClick={clear}>Start over</Button>}
        <p>Road readings, bus lines and forecasts here are mock data on real Karachi streets. Never drive or walk into water you cannot see the bottom of.</p>
      </footer>
    </div>
  )

  const way = chosen ? `${formatMinutes(chosen.minutes)}${chosen.via[0] ? ` by ${chosen.via[0]}` : ''}` : null
  return (
    <>
      <MapScreen
        title="Smart commute"
        tag={<DemoTag />}
        summary={ends.to && way ? `To ${ends.to.name}, ${way}` : 'Where are you going?'}
        label="Trip planner"
        sheet={sheet}
        map={map}
        away={asking !== null}
        panelRef={panel}
        className="lg:grid-cols-[minmax(0,1fr)_26rem]"
        canvas={(
        <Canvas
          label={asking ? 'Move the map until the pin is on the right spot. The arrow keys work too.' : 'Map of the routes. Move with the arrow keys, zoom with plus and minus. Everything on it is also listed in the panel.'}
          start={{ points: from && to ? [from.position, to.position] : HOME }}
          onReady={setMap}
          onPressEmpty={() => setPicked(null)}
          controls={
            <>
              {!asking && (
                <div className={cn('pointer-events-none absolute inset-x-3 top-3 z-[500] flex flex-wrap items-center gap-2 *:pointer-events-auto', picked && 'max-sm:invisible')}>
                  {routes.length > 0 && <div className="rounded-md bg-surface shadow-float"><Segmented label="Hazards shown" options={views} value={view} onValueChange={setView} /></div>}
                  {leaveIn > 0 && !following && <span className="rounded-sm bg-surface"><AiTag>Simulated AI forecast</AiTag></span>}
                </div>
              )}
              {!asking && <div className="above-cover absolute bottom-3 left-3 z-[500] rounded-md border border-line bg-surface px-3 py-2 shadow-card max-sm:hidden"><LevelKey /></div>}
              <MapButtons home={(m) => lookAt(m, chosen ? chosen.path : HOME, { ...ROOM, closest: chosen ? 15 : 12 })} className={cn((picked || asking) && 'max-sm:invisible', asking && 'bottom-28')} />
            </>
          }
        >
          <RouteLayers
            from={ends.from} to={ends.to} routes={asking ? [] : routes} chosen={asking ? null : chosen} onChoose={choose}
            hours={following ? 0 : leaveIn} whole={view === 'city' || !routes.length} picked={asking ? null : picked} onPick={setPicked} at={following ? (minute ?? undefined) : undefined}
          />
          {asking && (
            <SpotPicker
              asking={asking === 'from' ? 'Where do you start?' : 'Where are you going?'}
              onCancel={cancelPick}
              onDone={(at) => {
                const place = placeAt(at)
                useTravel.getState().remember(place)
                change({ [asking]: place })
                cancelPick()
              }}
            />
          )}
        </Canvas>
        )}
      >
          {journey && !(following && tab === 'plan') && (
            <button type="button" onClick={() => { change({ from: journey.trip.from, to: journey.trip.to, by: journey.trip.by, leaveIn: 0 }); setTab('plan') }} className="mb-3 flex min-h-11 w-full items-center gap-2.5 rounded-md bg-primary px-3 py-2 text-left text-small font-semibold text-on-primary transition-[scale] duration-150 active:scale-[0.99]">
              <Navigation size={17} aria-hidden className="shrink-0" /><span className="min-w-0 flex-1 truncate">On the way to {journey.trip.to.name}</span>Show
            </button>
          )}
          <Tabs
            headed
            label="Smart commute"
            value={tab}
            onValueChange={(v) => setTab(v as Tab)}
            items={[
              { value: 'plan', label: following ? 'Journey' : 'Plan', content: planTab },
              { value: 'commutes', label: 'My commutes', count: commutes.length || undefined, content: <CommutePanel onOpen={openSaved} onPlan={planAgain} onEdit={(commute) => setForm({ ownerId: commute.ownerId, trip: commute, commute })} /> },
              { value: 'history', label: 'History', content: <HistoryPanel onPlan={planAgain} /> },
            ]}
          />
      </MapScreen>
      <CommuteForm target={form} onClose={() => setForm(null)} />
    </>
  )
}

export default function Commute() {
  const { status, load } = useCity()
  const travel = useTravel((s) => s.status)
  const loadTravel = useTravel((s) => s.load)
  useEffect(() => {
    void load()
    void loadTravel()
  }, [load, loadTravel])
  if (status === 'error' || travel === 'error') {
    return (
      <div className="p-4 sm:p-6">
        <Card><EmptyState heading="h1" icon={MapPinned} title="The planner did not load" action={<Button onClick={() => { void load(); void loadTravel() }}>Try again</Button>}>Check your connection, then try again.</EmptyState></Card>
      </div>
    )
  }
  return <CommunityGate fallback={<MapScreenWaiting label="Loading the planner" />}>{status === 'ready' && travel === 'ready' ? <Planner /> : <MapScreenWaiting label="Loading the planner" />}</CommunityGate>
}
