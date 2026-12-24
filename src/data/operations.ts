import { checklists } from '@/config/work'
import { newOrder, type Officer, type WorkNote, type WorkOrder } from '@/domain/operations'
import type { CategoryId, Report } from '@/domain/types'

/** The demo departments' own records: who has each job, what they were told, and what they wrote down. */

const MIN = 60_000
const HR = 60 * MIN

export interface OperationsSnapshot {
  officers: Officer[]
  orders: Record<string, WorkOrder>
}

/** Null means accepted, but still waiting for someone to go. */
const crewOf: Record<string, string | null> = {
  'KHI-2041': 'kwsc-sajid', 'KHI-2040': 'kwsc-shabana', 'KHI-2034': 'kwsc-noor', 'KHI-2027': 'kwsc-waqar', 'KHI-2018': null, 'KHI-2015': 'kwsc-faisal', 'KHI-2014': 'kwsc-faisal', 'KHI-2009': 'kwsc-sajid',
  'KHI-2038': 'kmc-ghulam', 'KHI-2030': 'kmc-ghulam', 'KHI-2028': 'kmc-zubair', 'KHI-2024': 'kmc-samina', 'KHI-2022': 'kmc-haris', 'KHI-2017': 'kmc-samina', 'KHI-2010': null, 'KHI-2005': 'kmc-zubair', 'KHI-1988': 'kmc-lubna',
  'KHI-2031': 'sswmb-bashir', 'KHI-2029': 'sswmb-parveen', 'KHI-2025': 'sswmb-bashir', 'KHI-2020': 'sswmb-parveen', 'KHI-2013': null, 'KHI-2011': 'sswmb-bashir',
  'KHI-2039': 'ke-kashif', 'KHI-2012': 'ke-munir', 'KHI-2008': 'ke-sadia',
  'KHI-2021': 'traffic-shazia', 'KHI-2019': 'traffic-aftab',
  'KHI-2001': 'commissioner-nida',
}

/** What the desk usually tells a crew. Shown as a starting point, never sent unread. */
export const usualInstructions: Record<CategoryId, string> = {
  flooding: 'Bring a suction pump and rods. Clear the drain mouth before pumping, or the water comes back.',
  water: 'Close the nearest valve first and tell the street. Bring a clamp set and a spare length of pipe.',
  road: 'Barrier and lights go up before anything else. Bring fill, a plate and a compactor.',
  signal: 'Put someone on the junction before opening the controller. Bring a spare lamp set.',
  waste: 'Take a loader if there is rubble. Sweep and lime the spot after lifting.',
  electricity: 'Confirm the feeder is off before anyone climbs. Keep people five metres back.',
  streetlight: 'Check the switch box first. If the whole side is dark, it is rarely the lamps.',
  safety: 'Close the ground below before touching the structure. Call for a crane if it is over two metres.',
}

type LogSeed = [ago: number, by: string, body: string]
const logs: Record<string, LogSeed[]> = {
  'KHI-2041': [[12 * MIN, 'Imran Qureshi', 'Second pump requested from the Gulshan yard in case one is not enough.'], [5 * MIN, 'Sajid Mengal', 'On site. The drain by the petrol pump is packed with plastic. Starting there.']],
  'KHI-2034': [[2 * HR, 'Noor Jokhio', 'Main pump motor is burnt out. Mobile pump holds the level but does not lower it.'], [40 * MIN, 'Imran Qureshi', 'Spare motor leaves the workshop at 5 pm.']],
  'KHI-2027': [[5 * HR, 'Waqar Solangi', 'River is over the kerb on the Defence side. Nothing to pump until it drops.']],
  'KHI-2015': [[20 * HR, 'Faisal Rind', 'Both pumps running. Down 14 cm since last night.'], [3 * HR, 'Faisal Rind', 'Asked for a warning board at the entrance.']],
  'KHI-2030': [[3 * HR, 'Ghulam Junejo', 'Edge is still breaking away. Second barrier is up. Filling after 11 pm.']],
  'KHI-2012': [[26 * HR, 'Munir Baloch', 'Cooling fan is seized. Part ordered. Load moved to the next transformer until it arrives.']],
  'KHI-2021': [[8 * HR, 'Shazia Bhutto', 'Timing plan was never changed after the flyover works. New plan goes in tonight.']],
}

/** Rebuilt from the reports in this browser, so work someone already moved on keeps its place. */
export function seedOperations(reports: Report[], officers: Officer[], now: number): OperationsSnapshot {
  const orders: Record<string, WorkOrder> = {}
  for (const report of reports) {
    const accepted = report.history.find((e) => e.status === 'assigned')
    if (!accepted) continue
    const officerId = crewOf[report.id] ?? null
    const steps = checklists[report.category].map((s) => s.id)
    const done = report.status === 'in_progress' ? steps.slice(0, 1 + (report.id.charCodeAt(7) % 2)) : report.status === 'resolved' || report.status === 'confirmed' ? steps : []
    orders[report.id] = {
      ...newOrder(report, accepted.at),
      officerId,
      done,
      instructions: officerId ? usualInstructions[report.category] : '',
      plannedFor: officerId && report.status === 'assigned' ? now + (1 + (report.id.charCodeAt(7) % 4)) * HR : null,
      log: (logs[report.id] ?? []).map(([ago, by, body], i): WorkNote => ({ id: `${report.id}-log-${i}`, at: now - ago, by, body, shared: false })),
    }
  }
  return { officers, orders }
}

/** What a crew might send from the site, for the demo's live updates. */
export const fieldMessages: Record<CategoryId, string> = {
  flooding: 'On site. Pump is in the water and the level has started to drop.',
  water: 'On site. Found the crack, about a metre from the joint. Closing the valve now.',
  road: 'On site. Barrier is up and one lane is open. Cutting out the loose edge.',
  signal: 'On site. The controller has no power. Tracing the supply.',
  waste: 'On site. More than one load here. Second truck is on its way.',
  electricity: 'On site. Feeder confirmed off. Climbing now.',
  streetlight: 'On site. The switch box was forced open. Replacing the breaker.',
  safety: 'On site. The ground below is closed off. Waiting for the crane.',
}
