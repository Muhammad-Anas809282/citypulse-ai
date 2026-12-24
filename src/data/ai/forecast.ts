import { delayMinutes, type CitySignal, type District } from '@/domain/city'
import { isOpen } from '@/domain/community'
import { riskLevel, type DistrictRisk } from '@/domain/intelligence'
import { byDistrict } from '@/domain/pulse'
import type { Report } from '@/domain/types'

const place = (title: string) => title.split(/,| and the /)[0]!

/**
 * Simulated forecast of where the next day will be hardest. Rising water counts most, because it brings
 * the other problems with it. A real model would learn these weights from past storms.
 */
export function forecastRisk(districts: District[], reports: Report[], signals: CitySignal[]): DistrictRisk[] {
  const openIn = byDistrict(reports.filter(isOpen), (r) => r.position, districts)
  const seenIn = byDistrict(signals, (s) => s.at, districts)
  return districts
    .map(({ id }): DistrictRisk => {
      const serious = openIn(id).filter((r) => r.severity === 'high' || r.severity === 'critical')
      const drivers: { points: number; text: string }[] = seenIn(id).flatMap((s) => {
        if (s.kind === 'flood') return [{ points: s.depthCm.soon * 0.5 + Math.max(0, s.depthCm.soon - s.depthCm.now) * 0.5, text: s.depthCm.soon > s.depthCm.now ? `${place(s.title)} may reach ${s.depthCm.soon} cm of water` : `${place(s.title)} still holds ${s.depthCm.soon} cm of water` }]
        if (s.kind === 'drain' && s.blocked >= 60) return [{ points: s.blocked / 8, text: `${s.title} is ${s.blocked}% blocked` }]
        if (s.kind === 'power' && !s.planned) return [{ points: Math.min(12, s.homes / 500), text: `${s.homes.toLocaleString('en-GB')} homes without power near ${place(s.title)}` }]
        const delay = s.kind === 'traffic' ? delayMinutes(s, 'soon') : 0
        return delay >= 8 ? [{ points: Math.min(10, delay / 3), text: `${delay} minutes of delay on ${place(s.title)}` }] : []
      })
      if (serious.length) drivers.push({ points: serious.length * 5, text: `${serious.length} serious ${serious.length === 1 ? 'report is' : 'reports are'} still open` })
      const score = Math.round(Math.min(100, drivers.reduce((n, d) => n + d.points, 0)))
      return { districtId: id, score, level: riskLevel(score), drivers: drivers.sort((a, b) => b.points - a.points).map((d) => d.text).slice(0, 3) }
    })
    .sort((a, b) => b.score - a.score)
}
