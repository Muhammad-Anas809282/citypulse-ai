import type { ClientSession } from 'mongodb'
import { modeRules, travelModes, type ModeRules, type TravelMode } from '@/domain/commute'
import { defaultRules, defaultSettings, type PlatformRules } from '@/domain/platform'
import type { Deps } from './deps'
import type { PlatformDoc } from './docs'

/** The rules and settings in force. Read each time: they are one small document, and a stale rule is a wrong decision. */
export async function currentPlatform(deps: Pick<Deps, 'on'>, session?: ClientSession): Promise<PlatformDoc> {
  const saved = await deps.on('platform').findOne({ _id: 'platform' }, { session })
  // Settings added later are missing from an older document.
  return saved ? { ...saved, settings: { ...defaultSettings, ...saved.settings }, rules: { ...defaultRules, ...saved.rules } } : { _id: 'platform', version: 0, rules: defaultRules, settings: defaultSettings, changedBy: '', at: 0 }
}

/** The travel rules with the water limits in force. Never `applyRules`: it changes tables that every request shares. */
export const travelRules = ({ wade }: PlatformRules): Record<TravelMode, ModeRules> => Object.fromEntries(travelModes.map((m) => [m, { ...modeRules[m], wadeCm: wade[m] }])) as Record<TravelMode, ModeRules>
