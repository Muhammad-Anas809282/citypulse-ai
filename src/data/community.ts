import type { AlertPreferences, AppNotification, Citizen, Comment, CommunitySnapshot, DrawnMedia, Engagement, Report } from '@/domain/types'
import { KARACHI_CENTRE } from '@/domain/geo'
import { backfillHistory } from './lifecycle'

/** Demonstration community. Every person, report and reply here is fictional. */

const MIN = 60_000
const HR = 60 * MIN
const DAY = 24 * HR
const allAlerts: AlertPreferences = { replies: true, statusChanges: true, areaAlerts: true }

export const DEMO_CITIZEN_ID = 'demo-citizen'

type CitizenSeed = Pick<Citizen, 'id' | 'name' | 'homeArea' | 'bio'> & Partial<Citizen> & { joinedDays: number }

const citizenSeeds: CitizenSeed[] = [
  { id: DEMO_CITIZEN_ID, name: 'Ayesha Siddiqui', homeArea: 'Gulshan-e-Iqbal', followedAreas: ['Gulistan-e-Jauhar', 'North Karachi'], interests: ['flooding', 'road', 'water'], bio: 'Teacher. I walk to school through Block 13 and report what I trip over.', joinedDays: 210 },
  { id: 'bilal', name: 'Bilal Ahmed', homeArea: 'Gulshan-e-Iqbal', bio: 'Rides a motorbike to SITE every day, which is how I know every pothole by name.', joinedDays: 340 },
  { id: 'farah', name: 'Farah Naz', homeArea: 'North Karachi', bio: 'Runs a tuition centre near Nagan Chowrangi.', joinedDays: 190 },
  { id: 'danish', name: 'Danish Iqbal', homeArea: 'Saddar', bio: 'Shopkeeper on Zaib-un-Nisa Street. Here for signals and streetlights.', joinedDays: 280 },
  { id: 'zainab', name: 'Zainab Baloch', homeArea: 'Lyari', bio: 'Neighbourhood committee, Agra Taj Colony.', joinedDays: 400 },
  { id: 'kamran', name: 'Kamran Shah', homeArea: 'Orangi Town', bio: 'Street 14. We watch the nullah so you do not have to.', joinedDays: 155 },
  { id: 'maryam', name: 'Maryam Javed', homeArea: 'Clifton', bio: 'Architect. Cares about footpaths more than is reasonable.', joinedDays: 120 },
  { id: 'usman', name: 'Usman Raza', homeArea: 'Korangi', bio: 'Electrician, Korangi No. 5. Please do not touch hanging wires.', joinedDays: 260 },
  { id: 'hina', name: 'Hina Tariq', homeArea: 'Nazimabad', bio: '', hideName: true, joinedDays: 90 },
  { id: 'saad', name: 'Saad Memon', homeArea: 'PECHS', bio: 'Commutes on Shahrah-e-Faisal, twice a day, with patience.', joinedDays: 75 },
  { id: 'nadia', name: 'Nadia Farooqui', homeArea: 'Gulistan-e-Jauhar', bio: 'Student at KU. Reporting from the back of a rickshaw.', joinedDays: 60 },
  { id: 'rehan', name: 'Rehan Masih', homeArea: 'Malir', bio: 'Night shift nurse. I notice when lights are out.', joinedDays: 310 },
  { id: 'quickdeals', name: 'Quick Deals', homeArea: 'Saddar', bio: 'Best rates in town.', joinedDays: 6 },
]

let mediaId = 0
const media = (kind: DrawnMedia['kind'], scene: DrawnMedia['scene'], light: DrawnMedia['light'], seed: number, alt: string, extra: Partial<DrawnMedia> = {}): DrawnMedia => ({
  id: `m${++mediaId}`, kind, scene, light, seed, alt, ...(kind === 'video' && { duration: 12 }), ...extra,
})

type ReportSeed = Omit<Report, 'createdAt' | 'history'> & {
  ago: number
  /** The citizen was not happy with the repair, this long ago. */
  sentBack?: { ago: number; note: string }
  /** The department turned it down, this long ago. */
  declined?: { ago: number; note: string }
}

const reportSeeds: ReportSeed[] = [
  {
    id: 'KHI-2041', title: 'Knee-deep water at Nagan Chowrangi', area: 'North Karachi', place: 'Nagan Chowrangi, under the flyover', position: [24.965, 67.0669], category: 'flooding', severity: 'critical', status: 'in_progress', departmentId: 'kwsc', authorId: 'farah', ago: 18 * MIN, confirmCount: 142, followerCount: 61,
    body: 'Two lanes toward Sakhi Hassan are closed and motorbikes are stalling in the middle. The drain by the petrol pump is blocked with plastic. Children from the evening shift are waiting on the footpath with no way across.',
    media: [media('video', 'flood', 'rain', 11, 'Rain falling on a flooded road with a stranded car'), media('image', 'flood', 'rain', 11, 'Water up to the doors of a parked car', { framing: 'close' }), media('image', 'flood', 'dusk', 14, 'Flooded road at dusk', { framing: 'left' })],
  },
  {
    id: 'KHI-2040', title: 'Main line leaking on Rashid Minhas Road', area: 'Gulshan-e-Iqbal', place: 'Rashid Minhas Road, near Aladin turn', position: [24.9128, 67.1035], category: 'water', severity: 'moderate', status: 'assigned', departmentId: 'kwsc', authorId: DEMO_CITIZEN_ID, ago: 36 * MIN, confirmCount: 27, followerCount: 12,
    body: 'Clean water has been shooting out of a crack in the road since Fajr. Our block has had low pressure all week, and now it is running into the gutter.',
    media: [media('image', 'leak', 'day', 23, 'Water spraying from a broken road and running toward the gutter')],
  },
  {
    id: 'KHI-2039', title: 'Sparking wire on a pole in Korangi No. 5', area: 'Korangi', place: 'Korangi No. 5, opposite the government school', position: [24.8291, 67.133], category: 'electricity', severity: 'critical', status: 'assigned', departmentId: 'ke', authorId: 'usman', ago: 48 * MIN, confirmCount: 88, followerCount: 34,
    body: 'The joint near the transformer sparks every few minutes and burnt pieces are landing on the footpath. I have put a bench there so nobody stands under it. Please switch the feeder off before sending anyone up.',
    media: [media('video', 'sparks', 'night', 31, 'Sparks falling from wires on an electricity pole at night')],
  },
  {
    id: 'KHI-2038', title: 'Open manhole outside NIPA', area: 'Gulshan-e-Iqbal', place: 'NIPA Chowrangi, university side', position: [24.9176, 67.0969], category: 'road', severity: 'high', status: 'assigned', departmentId: 'kmc', authorId: 'bilal', ago: 64 * MIN, confirmCount: 73, followerCount: 29,
    body: 'The cover has been missing since Tuesday. Someone put a tyre and a stick with a red cloth, but you cannot see it at night. A rickshaw nearly went in this morning.',
    media: [media('image', 'manhole', 'day', 42, 'Open manhole marked with a tyre and a red cloth'), media('image', 'manhole', 'dusk', 42, 'The same manhole at dusk, hard to see', { framing: 'close' })],
  },
  {
    id: 'KHI-2037', title: 'Lane behind Moti Mahal has no lights', area: 'Gulshan-e-Iqbal', place: 'Lane behind Moti Mahal, Block 10-A', position: [24.9158, 67.0886], category: 'streetlight', severity: 'moderate', status: 'submitted', departmentId: 'kmc', authorId: 'saad', ago: 80 * MIN, confirmCount: 6, followerCount: 2,
    body: 'All the poles on the left side went out together, so it is probably one switch. Students cut through here after evening classes.',
    media: [media('image', 'streetlight', 'night', 48, 'Unlit lane with a person carrying a torch')],
  },
  {
    id: 'KHI-2036', title: 'Loose billboard frame over Shahrah-e-Faisal', area: 'PECHS', place: 'Shahrah-e-Faisal, near Nursery', position: [24.8612, 67.0628], category: 'safety', severity: 'high', status: 'under_review', departmentId: 'commissioner', authorId: 'saad', ago: 95 * MIN, confirmCount: 39, followerCount: 17,
    body: 'One leg of the frame has come away and it swings whenever the wind picks up. It hangs over the slow lane, where the buses stop.',
    media: [media('video', 'billboard', 'dusk', 57, 'Tilted billboard frame swinging above traffic')],
  },
  {
    id: 'KHI-2035', title: 'Signal dark at Shaheen Complex', area: 'Saddar', place: 'Shaheen Complex, II Chundrigar Road', position: [24.8508, 67.0195], category: 'signal', severity: 'moderate', status: 'under_review', departmentId: 'traffic', authorId: 'danish', ago: 130 * MIN, confirmCount: 51, followerCount: 14,
    body: 'All four sides are off. A man from the tea stall is directing traffic and doing a better job than the signal did, but he will need to sleep at some point.',
    media: [media('video', 'signal', 'dusk', 63, 'Cars queueing under a traffic signal with no lights')],
  },
  {
    id: 'KHI-2034', title: 'Nullah overflowing into Street 14', area: 'Orangi Town', place: 'Sector 11½, Street 14', position: [24.95, 66.999], category: 'flooding', severity: 'high', status: 'in_progress', departmentId: 'kwsc', authorId: 'kamran', ago: 3 * HR, confirmCount: 96, followerCount: 41,
    body: 'Water is entering ground-floor homes. The pump has not run since Fajr. Four families have moved their things to the roof.',
    media: [media('image', 'flood', 'rain', 74, 'Narrow street under brown floodwater'), media('image', 'flood', 'day', 76, 'Floodwater after the rain stopped', { framing: 'close' })],
  },
  {
    id: 'KHI-2033', title: 'Drain backing up on Johar Mor service road', area: 'Gulistan-e-Jauhar', place: 'Johar Mor, service road', position: [24.9046, 67.114], category: 'flooding', severity: 'moderate', status: 'under_review', departmentId: 'kwsc', authorId: 'nadia', ago: 4 * HR, confirmCount: 11, followerCount: 3,
    body: 'It has not rained here since morning and the water is still rising, so this is the drain and not the weather. Shops have put bricks at their doors.',
    media: [media('image', 'flood', 'day', 87, 'Standing water on a dry day')],
  },
  {
    id: 'KHI-2032', title: 'Cable hanging at head height near Disco Mor', area: 'North Karachi', place: 'Disco Mor, bus stop side', position: [24.9768, 67.0655], category: 'electricity', severity: 'high', status: 'submitted', departmentId: 'ke', authorId: 'farah', ago: 4 * HR + 30 * MIN, confirmCount: 9, followerCount: 4,
    body: 'It came down when a truck passed. Nobody knows if it is live. The bus stop is right under it, so people are standing on the road.',
    media: [media('image', 'sparks', 'dusk', 93, 'Loose cables hanging from a pole at dusk')],
  },
  {
    id: 'KHI-2031', title: 'Bins blocking the school gate', area: 'Nazimabad', place: 'Nazimabad No. 3, near the girls’ school', position: [24.9059, 67.0307], category: 'waste', severity: 'moderate', status: 'assigned', departmentId: 'sswmb', authorId: 'hina', ago: 5 * HR, confirmCount: 34, followerCount: 9,
    body: 'The skip has not been emptied this week, so people are leaving bags around it. The gate only opens halfway now.',
    media: [media('image', 'waste', 'day', 81, 'Garbage bags piled around a full skip')],
  },
  {
    id: 'KHI-2030', title: 'Road caved in near Safoora Chowrangi', area: 'Gulistan-e-Jauhar', place: 'Safoora Chowrangi, service road', position: [24.9387, 67.1557], category: 'road', severity: 'high', status: 'in_progress', departmentId: 'kmc', authorId: 'nadia', ago: 7 * HR, confirmCount: 118, followerCount: 47,
    body: 'A hole the size of a car opened after the pipe work. There is a barrier on one side only. Buses are squeezing past with their wheels on the edge.',
    media: [media('image', 'cavein', 'day', 95, 'Collapsed road section behind a striped barrier'), media('image', 'cavein', 'day', 95, 'Broken edge of the hole up close', { framing: 'close' }), media('image', 'cavein', 'dusk', 96, 'The hole at dusk with traffic passing', { framing: 'left' })],
  },
  {
    id: 'KHI-2026', title: 'No water in Block 13-D for six days', area: 'Gulshan-e-Iqbal', place: 'Block 13-D, near the park', position: [24.9062, 67.0825], category: 'water', severity: 'high', status: 'under_review', departmentId: 'kwsc', authorId: 'bilal', ago: 26 * HR, confirmCount: 64, followerCount: 22,
    body: 'The line comes for ten minutes at 3 am and then nothing. A tanker now costs more than our electricity bill. If your street has the same problem, please confirm so they can see it is not one house.',
    media: [],
  },
  {
    id: 'KHI-2024', title: 'Streetlight out at the Block 7 bus stop', area: 'Gulshan-e-Iqbal', place: 'Block 7 bus stop, University Road', position: [24.922, 67.089], category: 'streetlight', severity: 'moderate', status: 'resolved', departmentId: 'kmc', authorId: DEMO_CITIZEN_ID, ago: 31 * HR, confirmCount: 16, followerCount: 5,
    body: 'The light over the stop has been off for a week. Girls from the evening college wait here in the dark, so they stand on the road instead.',
    media: [media('image', 'streetlight', 'night', 171, 'Bus stop on a dark road with the nearest light off')],
  },
  {
    id: 'KHI-2029', title: 'Garbage not lifted for five days', area: 'Lyari', place: 'Agra Taj Colony, main lane', position: [24.8716, 66.982], category: 'waste', severity: 'moderate', status: 'resolved', departmentId: 'sswmb', authorId: 'zainab', ago: 29 * HR, confirmCount: 57, followerCount: 20,
    body: 'The heap had reached the clinic steps. Update: a crew came this morning and cleared it. Second photo is from after they left.',
    media: [media('image', 'waste', 'day', 102, 'Heap of garbage in a narrow lane'), media('image', 'waste', 'day', 102, 'The same lane after it was cleared', { fixed: true })],
  },
  {
    id: 'KHI-2022', title: 'Whole lane dark behind Malir Halt', area: 'Malir', place: 'Lane behind Malir Halt station', position: [24.8844, 67.1746], category: 'streetlight', severity: 'moderate', status: 'assigned', departmentId: 'kmc', authorId: 'rehan', ago: 2 * DAY, confirmCount: 31, followerCount: 11,
    body: 'Six lights, none working. I finish my shift at 2 am and walk this lane with my phone torch. Two people have been robbed here this month.',
    media: [media('image', 'streetlight', 'night', 113, 'Dark lane with one working streetlight in the distance')],
  },
  {
    id: 'KHI-2019', title: 'Signal stuck on red at Do Talwar', area: 'Clifton', place: 'Do Talwar roundabout, Clifton side', position: [24.821, 67.0341], category: 'signal', severity: 'low', status: 'resolved', departmentId: 'traffic', authorId: 'maryam', ago: 2 * DAY + 5 * HR, confirmCount: 22, followerCount: 6,
    body: 'It stayed red for eleven minutes. People started treating it as a suggestion. Fixed the same evening, thank you.',
    media: [media('image', 'signal', 'day', 124, 'Traffic signal above a row of waiting cars')],
  },
  {
    id: 'KHI-2017', title: 'Two streetlights out on Khayaban-e-Ittehad', area: 'DHA Phase 6', place: 'Khayaban-e-Ittehad, near Street 32', position: [24.799, 67.07], category: 'streetlight', severity: 'low', status: 'confirmed', departmentId: 'kmc', authorId: 'maryam', ago: 3 * DAY, confirmCount: 12, followerCount: 4,
    body: 'The two lights before the turn are out, so the speed bump is invisible until you are on it.',
    media: [media('image', 'streetlight', 'night', 133, 'Road with two unlit streetlights'), media('image', 'streetlight', 'night', 133, 'All streetlights working again', { fixed: true })],
  },
  {
    id: 'KHI-2012', title: 'Transformer trips every evening', area: 'Landhi', place: 'Landhi No. 6, Babar Market', position: [24.8467, 67.1898], category: 'electricity', severity: 'moderate', status: 'in_progress', departmentId: 'ke', authorId: 'usman', ago: 4 * DAY, confirmCount: 45, followerCount: 16,
    body: 'Seven to nine, every day, exactly when the shops are busy. The fan of the transformer is not turning.',
    media: [media('image', 'sparks', 'dusk', 142, 'Transformer and tangled wires on a pole')],
  },
  {
    id: 'KHI-1988', title: 'Broken footpath outside the Block 13 park', area: 'Gulshan-e-Iqbal', place: 'Block 13-A, park gate', position: [24.9025, 67.0765], category: 'road', severity: 'low', status: 'confirmed', departmentId: 'kmc', authorId: DEMO_CITIZEN_ID, ago: 9 * DAY, confirmCount: 18, followerCount: 5,
    body: 'The slabs have lifted and older people are walking on the road instead. My students counted fourteen loose ones.',
    media: [media('image', 'cavein', 'day', 157, 'Broken paving behind a small barrier', { framing: 'close' })],
  },
  {
    id: 'KHI-2028', title: 'Estate Avenue is more hole than road', area: 'SITE', place: 'Estate Avenue, near Habib Bank Chowrangi', position: [24.9098, 67.0121], category: 'road', severity: 'high', status: 'assigned', departmentId: 'kmc', authorId: 'bilal', ago: 25 * HR, confirmCount: 41, followerCount: 13,
    body: 'Container trucks swerve to the wrong side to save their tyres. On a bike you have to choose between the hole and the truck.',
    media: [media('image', 'cavein', 'day', 181, 'Broken road surface with a barrier beside it')],
  },
  {
    id: 'KHI-2027', title: 'Korangi Causeway is going under again', area: 'Korangi', place: 'Korangi Causeway, Defence side', position: [24.8282, 67.0985], category: 'flooding', severity: 'high', status: 'in_progress', departmentId: 'kwsc', authorId: 'usman', ago: 27 * HR, confirmCount: 93, followerCount: 38,
    body: 'The river is over the kerb on the Defence side. Police are turning cars back, but motorbikes are still trying to cross.',
    media: [media('image', 'flood', 'rain', 184, 'River water covering a low road')],
  },
  {
    id: 'KHI-2025', title: 'Garbage is being tipped into the nullah', area: 'Orangi Town', place: 'Sector 10, nullah bridge', position: [24.9475, 67.0051], category: 'waste', severity: 'moderate', status: 'assigned', departmentId: 'sswmb', authorId: 'kamran', ago: 30 * HR, confirmCount: 36, followerCount: 10,
    body: 'Donkey carts empty here every morning because the skip was taken away. This is the same nullah that floods Street 14.',
    media: [media('image', 'waste', 'day', 187, 'Garbage heaped on the bank of a drain')],
  },
  {
    id: 'KHI-2023', title: 'Sewage mixing with the water line', area: 'Malir', place: 'Khokhrapar No. 2, main street', position: [24.8905, 67.1965], category: 'water', severity: 'high', status: 'under_review', departmentId: 'kwsc', authorId: 'rehan', ago: 40 * HR, confirmCount: 58, followerCount: 21,
    body: 'The tap water smells and has turned grey. Three children in our lane have a bad stomach. We are buying cans, but not everyone can.',
    media: [media('image', 'leak', 'day', 190, 'Water rising from a broken road and running to the gutter')],
  },
  {
    id: 'KHI-2021', title: 'Signal timing is wrong at Board Office', area: 'Nazimabad', place: 'Board Office, Shahrah-e-Sher Shah Suri', position: [24.9141, 67.044], category: 'signal', severity: 'moderate', status: 'in_progress', departmentId: 'traffic', authorId: 'hina', ago: 50 * HR, confirmCount: 29, followerCount: 7,
    body: 'Eight seconds of green for the busy side and a full minute for the empty one. The queue reaches the flyover by five.',
    media: [media('image', 'signal', 'day', 193, 'Cars waiting at a traffic signal')],
  },
  {
    id: 'KHI-2020', title: 'Market waste left on the road at Empress Market', area: 'Saddar', place: 'Empress Market, parking side', position: [24.8608, 67.0262], category: 'waste', severity: 'moderate', status: 'assigned', departmentId: 'sswmb', authorId: 'danish', ago: 52 * HR, confirmCount: 48, followerCount: 12,
    body: 'Fruit crates and peelings cover one lane after closing. By morning the crows have spread it to the bus stop.',
    media: [media('image', 'waste', 'dusk', 196, 'Crates and bags piled beside a market')],
  },
  {
    id: 'KHI-2018', title: 'Rainwater still standing after three days', area: 'North Karachi', place: 'Power House Chowrangi, service lane', position: [24.985, 67.0635], category: 'flooding', severity: 'moderate', status: 'assigned', departmentId: 'kwsc', authorId: 'farah', ago: 60 * HR, confirmCount: 22, followerCount: 6,
    body: 'The rain stopped long ago and the water has turned green. Mosquitoes have moved in. The drain opening is under the parked vans.',
    media: [media('image', 'flood', 'day', 199, 'Standing water in a service lane')],
  },
  {
    id: 'KHI-2016', title: 'Row of potholes on Landhi Road', area: 'Landhi', place: 'Landhi Road, before Babar Market', position: [24.844, 67.1842], category: 'road', severity: 'moderate', status: 'under_review', departmentId: 'kmc', authorId: 'usman', ago: 78 * HR, confirmCount: 33, followerCount: 8,
    body: 'Eleven of them on the bus side. When it rains they fill up and you find out how deep each one is with your axle.',
    media: [media('image', 'cavein', 'day', 202, 'Potholes along the edge of a road', { framing: 'left' })],
  },
  {
    id: 'KHI-2015', title: 'KPT underpass closed by water', area: 'Clifton', place: 'KPT underpass, Clifton side', position: [24.8168, 67.0325], category: 'flooding', severity: 'high', status: 'in_progress', departmentId: 'kwsc', authorId: 'maryam', ago: 82 * HR, confirmCount: 84, followerCount: 26,
    body: 'The pumps are on and it is slowly going down, but the entrance has no warning sign. Two cars have already been pulled out.',
    media: [media('video', 'flood', 'rain', 205, 'Rain falling on a flooded underpass')],
  },
  {
    id: 'KHI-2014', title: 'Hydrant dripping onto the footpath', area: 'DHA Phase 6', place: 'Khayaban-e-Shahbaz, corner of Street 20', position: [24.8035, 67.0688], category: 'water', severity: 'low', status: 'confirmed', departmentId: 'kwsc', authorId: 'maryam', ago: 88 * HR, confirmCount: 5, followerCount: 1,
    body: 'A small leak, but it has made the tiles green and slippery. Someone will fall sooner or later.',
    media: [media('image', 'leak', 'day', 208, 'Water running across a footpath')],
  },
  {
    id: 'KHI-2013', title: 'Building rubble dumped on the footpath', area: 'Gulistan-e-Jauhar', place: 'Block 14, behind the shops', position: [24.9142, 67.129], category: 'waste', severity: 'low', status: 'assigned', departmentId: 'sswmb', authorId: 'nadia', ago: 92 * HR, confirmCount: 19, followerCount: 3,
    body: 'Somebody finished a bathroom and left the old one here. The garbage truck will not take it, so it stays and it grows.',
    media: [media('image', 'waste', 'day', 212, 'Rubble and bags on a footpath', { framing: 'close' })],
  },
  {
    id: 'KHI-2011', title: 'Skip behind the towel mills overflowing', area: 'SITE', place: 'Siemens Chowrangi, back lane', position: [24.901, 67.001], category: 'waste', severity: 'moderate', status: 'resolved', departmentId: 'sswmb', authorId: 'bilal', ago: 102 * HR, confirmCount: 14, followerCount: 2,
    body: 'Workers walk through this lane at shift change. The skip had not been lifted for nine days.',
    media: [media('image', 'waste', 'day', 215, 'Overflowing skip in an industrial lane')],
  },
  {
    id: 'KHI-2010', title: 'Three lights out near the vegetable market', area: 'Korangi', place: 'Korangi No. 6, vegetable market road', position: [24.8352, 67.142], category: 'streetlight', severity: 'low', status: 'assigned', departmentId: 'kmc', authorId: 'usman', ago: 108 * HR, confirmCount: 17, followerCount: 4,
    body: 'The stalls close at ten and the last hour is done by phone torch. The poles are fine, so it is only the lamps.',
    media: [media('image', 'streetlight', 'night', 218, 'Market road with several lights off')],
  },
  {
    id: 'KHI-2008', title: 'Wire hanging low over the school lane', area: 'Malir', place: 'Malir Cantt Road, school lane', position: [24.8975, 67.208], category: 'electricity', severity: 'moderate', status: 'confirmed', departmentId: 'ke', authorId: 'rehan', ago: 5 * DAY, confirmCount: 26, followerCount: 6,
    body: 'A tall child could touch it. The van driver lifts it with a stick, which is not a system.',
    media: [media('image', 'sparks', 'day', 221, 'Loose wire hanging above a lane')],
  },
  {
    id: 'KHI-2005', title: 'Speed bump broken into sharp pieces', area: 'North Karachi', place: 'Sector 11-C, near the park', position: [24.9712, 67.0725], category: 'road', severity: 'moderate', status: 'confirmed', departmentId: 'kmc', authorId: 'farah', ago: 132 * HR, confirmCount: 21, followerCount: 3,
    body: 'Half of the bump is gone and the bolts are still there, pointing up. Two flat tyres this week that I know of.',
    media: [media('image', 'cavein', 'day', 224, 'Broken speed bump behind a small barrier', { framing: 'close' })],
  },
  {
    id: 'KHI-2001', title: 'Wall leaning over the nullah path', area: 'Orangi Town', place: 'Sector 9, path beside the nullah', position: [24.9402, 66.9975], category: 'safety', severity: 'high', status: 'confirmed', departmentId: 'commissioner', authorId: 'kamran', ago: 6 * DAY, confirmCount: 44, followerCount: 9,
    body: 'The rain washed out the ground under it. Children use this path to reach school. We tied a rope across, but a rope is not a repair.',
    media: [],
  },
  /* Small things that wait in every department's queue. */
  {
    id: 'KHI-2009', title: 'Gutter overflowing outside the clinic again', area: 'Nazimabad', place: 'Nazimabad No. 4, clinic lane', position: [24.9187, 67.0312], category: 'flooding', severity: 'moderate', status: 'assigned', departmentId: 'kwsc', authorId: 'hina', ago: 110 * HR, confirmCount: 24, followerCount: 5,
    body: 'Sewage comes up through the gutter every evening. Patients step over it on bricks to reach the door.',
    media: [media('image', 'flood', 'day', 231, 'Dirty water standing in a lane')],
    sentBack: { ago: 5 * HR, note: 'It was fixed, then came back. Dry for one day, and overflowing again since this morning.' },
  },
  {
    id: 'KHI-2007', title: 'Garbage skip without a lid by the tuition centres', area: 'PECHS', place: 'Block 2, Khalid Bin Waleed Road', position: [24.8703, 67.0571], category: 'waste', severity: 'low', status: 'under_review', departmentId: 'sswmb', authorId: 'saad', ago: 123 * HR, confirmCount: 7, followerCount: 1,
    body: 'The lid went months ago. Cats pull the bags out and the lane has to be swept twice.',
    media: [media('image', 'waste', 'day', 234, 'Open skip with bags spilling out')],
  },
  {
    id: 'KHI-2006', title: 'Cable box door hanging open', area: 'Clifton', place: 'Block 5, near the Bilawal Chowrangi park', position: [24.8179, 67.0229], category: 'electricity', severity: 'low', status: 'submitted', departmentId: 'ke', authorId: 'maryam', ago: 127 * HR, confirmCount: 8, followerCount: 2,
    body: 'The cable box beside the park has lost its lock. Nothing is loose yet, but the door swings when the wind blows.',
    media: [media('image', 'sparks', 'day', 237, 'Street cable box with its door open')],
  },
  {
    id: 'KHI-2004', title: 'Loose slabs on the footpath at Regal Chowk', area: 'Saddar', place: 'Regal Chowk, electronics market side', position: [24.8615, 67.0242], category: 'road', severity: 'low', status: 'under_review', departmentId: 'kmc', authorId: 'danish', ago: 135 * HR, confirmCount: 15, followerCount: 2,
    body: 'Four slabs rock when you step on them and splash everyone after rain. Shoppers walk on the road to avoid them.',
    media: [media('image', 'cavein', 'day', 240, 'Uneven paving slabs on a busy footpath', { framing: 'close' })],
  },
  {
    id: 'KHI-2003', title: 'Pedestrian signal never turns green at Tariq Road', area: 'PECHS', place: 'Tariq Road, Liberty corner', position: [24.8724, 67.0619], category: 'signal', severity: 'low', status: 'under_review', departmentId: 'traffic', authorId: 'saad', ago: 138 * HR, confirmCount: 13, followerCount: 3,
    body: 'You press the button and nothing happens. People cross in groups and hope the cars notice.',
    media: [media('image', 'signal', 'day', 243, 'Crossing under a traffic signal')],
  },
  {
    id: 'KHI-2002', title: 'Old hoarding leaning by the football ground', area: 'Lyari', place: 'Kakri Ground, gate side', position: [24.8629, 66.9955], category: 'safety', severity: 'low', status: 'under_review', departmentId: 'commissioner', authorId: 'zainab', ago: 141 * HR, confirmCount: 11, followerCount: 2,
    body: 'The hoarding is empty now and one post is bending. It is behind a fence, so nobody walks under it.',
    media: [media('image', 'billboard', 'day', 246, 'Empty hoarding leaning behind a fence')],
  },
  {
    id: 'KHI-2000', title: 'Rubble left beside the road after a wall came down', area: 'Korangi', place: 'Korangi No. 3, mosque road', position: [24.8259, 67.1204], category: 'waste', severity: 'low', status: 'submitted', departmentId: 'sswmb', authorId: 'usman', ago: 150 * HR, confirmCount: 9, followerCount: 1,
    body: 'About one truck of rubble. It is off the road, but the bin lorry goes past it every week.',
    media: [media('image', 'waste', 'day', 249, 'Heap of rubble beside a road')],
  },
  {
    id: 'KHI-1999', title: 'Public tap leaking all day', area: 'Lyari', place: 'Cheel Chowk, beside the tea stall', position: [24.8741, 67.0077], category: 'water', severity: 'low', status: 'under_review', departmentId: 'kwsc', authorId: 'zainab', ago: 155 * HR, confirmCount: 10, followerCount: 2,
    body: 'The tap never closes fully. It is a small leak, but clean water runs into the gutter all day.',
    media: [media('image', 'leak', 'day', 252, 'Water running from a tap into the gutter')],
  },
  /* The AI was not sure about these, so a moderator reads them first. */
  {
    id: 'KHI-2044', title: 'Music from the wedding hall until two at night', area: 'Nazimabad', place: 'Nazimabad No. 2, hall lane', position: [24.9101, 67.0349], category: 'safety', severity: 'low', status: 'submitted', departmentId: 'commissioner', authorId: 'hina', ago: 4 * MIN, confirmCount: 2, followerCount: 1,
    body: 'Every weekend the hall in our lane plays music until two. Board exams start on Monday and nobody here can study or sleep.',
    media: [],
    triage: { category: null, confidence: 0, severity: 'low', departmentId: 'commissioner', verdict: 'review', corrected: [] },
  },
  {
    id: 'KHI-2043', title: 'Generators on rent for every shop', area: 'Saddar', place: 'Zaib-un-Nisa Street', position: [24.8562, 67.0291], category: 'electricity', severity: 'low', status: 'submitted', departmentId: 'ke', authorId: 'quickdeals', ago: 9 * MIN, confirmCount: 0, followerCount: 1,
    body: 'No power in your shop again? Generators and UPS on rent, best price in Saddar. Same day delivery, message us.',
    media: [],
    triage: { category: 'electricity', confidence: 0.67, severity: 'moderate', departmentId: 'ke', verdict: 'review', corrected: ['severity'] },
  },
  {
    id: 'KHI-2042', title: 'Only air comes out of the taps upstairs', area: 'Gulistan-e-Jauhar', place: 'Block 15, near Perfume Chowk', position: [24.9111, 67.1279], category: 'water', severity: 'moderate', status: 'submitted', departmentId: 'kwsc', authorId: 'nadia', ago: 15 * MIN, confirmCount: 3, followerCount: 1,
    body: 'The motor runs but the upper floors get nothing. The ground floor is fine. Three buildings beside us have the same since yesterday.',
    media: [],
    triage: { category: 'electricity', confidence: 0.41, severity: 'moderate', departmentId: 'ke', verdict: 'review', corrected: ['category', 'department'] },
  },
  /* Turned down by a department. The people who sent them may ask for a second look. */
  {
    id: 'KHI-1998', title: 'Kiosk blocking the whole footpath', area: 'Saddar', place: 'Kharadar, Bombay Bazaar', position: [24.8508, 67.0021], category: 'road', severity: 'low', status: 'rejected', departmentId: 'kmc', authorId: 'zainab', ago: 160 * HR, confirmCount: 14, followerCount: 3,
    body: 'A tea kiosk takes up the footpath from the wall to the kerb. People with prams and wheelchairs have to go onto the road.',
    media: [],
    declined: { ago: 40 * HR, note: 'On private property. The kiosk belongs to the shop behind it.' },
  },
  {
    id: 'KHI-1997', title: 'Broken gutter lid and a bad smell', area: 'Orangi Town', place: 'Street 9', position: [24.9463, 66.9931], category: 'flooding', severity: 'moderate', status: 'rejected', departmentId: 'kwsc', authorId: 'kamran', ago: 163 * HR, confirmCount: 9, followerCount: 2,
    body: 'The gutter lid is broken and the smell reaches every house. Children walk past it to school.',
    media: [],
    declined: { ago: 20 * HR, note: 'Not enough detail to find it. Street 9 is two kilometres long. Please name something nearby.' },
  },
  {
    id: 'KHI-1996', title: 'Branches touching the wires in Block 13', area: 'Gulshan-e-Iqbal', place: 'Block 13-C, second lane', position: [24.9035, 67.0789], category: 'electricity', severity: 'moderate', status: 'rejected', departmentId: 'ke', authorId: DEMO_CITIZEN_ID, ago: 166 * HR, confirmCount: 6, followerCount: 2,
    body: 'The neem tree has grown into the electric wires. They rub and buzz when it is windy.',
    media: [media('image', 'sparks', 'day', 258, 'Branches among the wires on a pole')],
    declined: { ago: 30 * HR, note: 'Not enough detail to find it. Please send the number painted on the pole.' },
  },
]

type CommentSeed = [id: string, reportId: string, authorId: string, ago: number, helpful: number, body: string, extra?: Partial<Comment>]
const official = { official: true }

const commentSeeds: CommentSeed[] = [
  ['c1', 'KHI-2041', 'kwsc', 6 * MIN, 38, 'A suction pump has left the North Karachi yard. Expect it at the petrol pump side within 40 minutes. Please keep the left lane clear.', official],
  ['c2', 'KHI-2041', 'bilal', 14 * MIN, 21, 'Avoid it completely. Go through Power House and come out near Sakhi Hassan.'],
  ['c3', 'KHI-2041', 'hina', 11 * MIN, 6, 'Is Power House clear, or is that filling up as well?', { parentId: 'c2' }],
  ['c4', 'KHI-2041', 'bilal', 9 * MIN, 12, 'Clear ten minutes ago. Slow, but moving.', { parentId: 'c2' }],
  ['c5', 'KHI-2041', 'nadia', 4 * MIN, 3, 'The footpath side is lower than it looks. A man just lost his shoe in it.'],
  ['c6', 'KHI-2040', 'kwsc', 12 * MIN, 9, 'Assigned to the Gulshan leak repair team. The valve will be closed at 5 pm, so please store water.', official],
  ['c7', 'KHI-2040', 'bilal', 28 * MIN, 4, 'Same line burst in March, about ten metres from here.'],
  ['c8', 'KHI-2039', 'ke', 30 * MIN, 27, 'Feeder has been switched off for safety. A crew is on the way. Please stay five metres from the pole.', official],
  ['c9', 'KHI-2039', 'rehan', 41 * MIN, 15, 'If anyone is burnt, cool it under running water and go straight to Indus Hospital. Do not put toothpaste on it.'],
  ['c10', 'KHI-2038', 'nadia', 50 * MIN, 8, 'I pass here at 7 every evening. It is impossible to see.'],
  ['c11', 'KHI-2038', DEMO_CITIZEN_ID, 40 * MIN, 5, 'Told my students to use the other side until it is covered.'],
  ['c12', 'KHI-2038', 'bilal', 33 * MIN, 2, 'Thank you. I will add a reflector tonight.', { parentId: 'c11' }],
  ['c13', 'KHI-2036', 'danish', 70 * MIN, 7, 'The one near Gora Qabristan fell in the last storm. This is not something to wait on.'],
  ['c14', 'KHI-2035', 'saad', 100 * MIN, 11, 'Took me 35 minutes to cross. Use the Burns Road side.'],
  ['c15', 'KHI-2034', 'kwsc', 2 * HR, 19, 'The Sector 11½ pump is being repaired. A mobile pump is running from the Street 12 side until then.', official],
  ['c16', 'KHI-2034', 'zainab', 150 * MIN, 14, 'We have dry blankets in Lyari. Tell us where to bring them.'],
  ['c17', 'KHI-2034', 'kamran', 140 * MIN, 9, 'The mosque on Street 12, please. Ask for the committee.', { parentId: 'c16' }],
  ['c18', 'KHI-2030', 'kmc', 4 * HR, 22, 'Second barrier placed. Filling starts tonight after 11 pm to avoid traffic.', official],
  ['c19', 'KHI-2030', DEMO_CITIZEN_ID, 6 * HR, 6, 'School vans should turn at Kamran Chowrangi until this is filled.'],
  ['c20', 'KHI-2026', 'farah', 20 * HR, 10, 'Same in Sector 11-C. Ten minutes at night, then nothing.'],
  ['c26', 'KHI-2024', 'kmc', 3 * HR, 4, 'Both lamps at the stop have been replaced and the switch box is locked again.', official],
  ['c21', 'KHI-2029', 'sswmb', 5 * HR, 16, 'Cleared this morning. The lane is back on the Tuesday and Friday route.', official],
  ['c22', 'KHI-2029', 'zainab', 4 * HR, 13, 'Confirmed, it is clean. The clinic opened its front door again.'],
  ['c23', 'KHI-2022', 'kamran', 40 * HR, 4, 'We raised money for two solar lights in our street. Happy to share where we bought them.'],
  ['c24', 'KHI-2012', 'danish', 3 * DAY, 3, 'Evening load. They need a second transformer, not another fuse.'],
  ['c27', 'KHI-2035', 'quickdeals', 86 * MIN, 0, 'Signal off means power off! Generators and UPS on rent, best price in Saddar. Message me.'],
  ['c28', 'KHI-2026', 'saad', 17 * HR + 5 * MIN, 1, 'Six days without water and these idiots are still asleep in their office.'],
  ['c25', 'KHI-1988', 'kmc', 5 * DAY, 8, 'Slabs relaid along the full gate side.', official],
]

const engagementSeeds: Record<string, Partial<Engagement>> = {
  [DEMO_CITIZEN_ID]: { confirmed: ['KHI-2038', 'KHI-2030', 'KHI-2029'], saved: ['KHI-2041', 'KHI-2026'], followed: ['KHI-2030', 'KHI-2038'], helpful: ['c2'] },
  bilal: { confirmed: ['KHI-2041', 'KHI-2040', 'KHI-2030'], followed: ['KHI-2041'] },
  farah: { confirmed: ['KHI-2026', 'KHI-2034'] },
  danish: { confirmed: ['KHI-2036', 'KHI-2012', 'KHI-2019'] },
  zainab: { confirmed: ['KHI-2034', 'KHI-2031'] },
  kamran: { confirmed: ['KHI-2022', 'KHI-2041'] },
  maryam: { confirmed: ['KHI-2035', 'KHI-2036'] },
  usman: { confirmed: ['KHI-2022', 'KHI-2034'] },
  saad: { confirmed: ['KHI-2035', 'KHI-2030'] },
  nadia: { confirmed: ['KHI-2038', 'KHI-2041'] },
  rehan: { confirmed: ['KHI-2039', 'KHI-2012'] },
}

type NotificationSeed = Omit<AppNotification, 'recipientId' | 'createdAt'> & { ago: number }

const notificationSeeds: NotificationSeed[] = [
  { id: 'n1', kind: 'official', title: 'KWSC replied to your report', body: 'The valve will be closed at 5 pm, so please store water.', reportId: 'KHI-2040', ago: 12 * MIN, read: false },
  { id: 'n2', kind: 'area_alert', title: 'Flooding near you', body: 'Knee-deep water at Nagan Chowrangi. 142 people have confirmed it.', reportId: 'KHI-2041', area: 'North Karachi', ago: 16 * MIN, read: false },
  { id: 'n3', kind: 'milestone', title: '25 people confirmed your report', body: 'Main line leaking on Rashid Minhas Road now ranks higher in the KWSC queue.', reportId: 'KHI-2040', ago: 22 * MIN, read: false },
  { id: 'n8', kind: 'status', title: 'KMC says your report is fixed', body: 'Streetlight out at the Block 7 bus stop. Do you agree?', reportId: 'KHI-2024', ago: 3 * HR, read: false },
  { id: 'n4', kind: 'reply', title: 'Bilal Ahmed replied to you', body: 'Thank you. I will add a reflector tonight.', reportId: 'KHI-2038', ago: 33 * MIN, read: true },
  { id: 'n5', kind: 'status', title: 'A report you follow is in progress', body: 'Road caved in near Safoora Chowrangi. Filling starts tonight after 11 pm.', reportId: 'KHI-2030', ago: 4 * HR, read: true },
  { id: 'n9', kind: 'status', title: 'K-Electric did not accept your report', body: 'Branches touching the wires in Block 13. Please send the number painted on the pole.', reportId: 'KHI-1996', ago: 30 * HR, read: true },
  { id: 'n6', kind: 'area_alert', title: 'Water shortage in your area', body: '64 people in Gulshan-e-Iqbal report no supply in Block 13-D.', reportId: 'KHI-2026', area: 'Gulshan-e-Iqbal', ago: 25 * HR, read: true },
  { id: 'n7', kind: 'status', title: 'Your report was fixed', body: 'KMC relaid the footpath outside the Block 13 park. You confirmed the fix.', reportId: 'KHI-1988', ago: 5 * DAY, read: true },
]

/** Seeds hold ages, not dates, so the demo always looks like it happened today. */
export function seedCommunity(now: number): CommunitySnapshot {
  const comments: Comment[] = commentSeeds.map(([id, reportId, authorId, ago, helpfulCount, body, extra]) => ({ id, reportId, authorId, body, helpfulCount, createdAt: now - ago, ...extra }))
  return {
    citizens: citizenSeeds.map(({ joinedDays, ...c }) => ({
      followedAreas: [], interests: [], hideName: false, alerts: allAlerts, onboarded: true, ...c, joinedAt: now - joinedDays * DAY,
    })),
    reports: reportSeeds.map(({ ago, sentBack, declined, ...seed }) => {
      const report = { ...seed, createdAt: now - ago }
      if (declined) {
        const at = now - declined.ago
        return { ...report, history: [...backfillHistory({ ...report, status: 'under_review' }, [], at), { id: `${seed.id}-declined`, status: 'rejected' as const, at, by: seed.departmentId, note: declined.note }] }
      }
      if (!sentBack) return { ...report, history: backfillHistory(report, comments, now) }
      const at = now - sentBack.ago
      return { ...report, history: [...backfillHistory({ ...report, status: 'resolved' }, comments, at - 20 * HR), { id: `${seed.id}-sent-back`, status: 'assigned' as const, at, by: 'citizen' as const, note: sentBack.note }] }
    }),
    comments,
    engagement: Object.fromEntries(citizenSeeds.map((c) => [c.id, { confirmed: [], saved: [], followed: [], helpful: [], ...engagementSeeds[c.id] }])),
    notifications: notificationSeeds.map(({ ago, ...n }) => ({ ...n, recipientId: DEMO_CITIZEN_ID, createdAt: now - ago })),
  }
}

/**
 * Data saved in this browser before phase 3 has no positions or timelines, and before phase 7 it has fewer reports. Fills them in and adds
 * the newer demo entries, so nobody loses the account or comments they already made.
 */
export function upgradeSnapshot(saved: CommunitySnapshot, now: number): CommunitySnapshot {
  const fresh = seedCommunity(now)
  const add = <T extends { id: string }>(mine: T[], theirs: T[]) => [...mine, ...theirs.filter((t) => !mine.some((m) => m.id === t.id))]
  const comments = add(saved.comments, fresh.comments)
  const reports = saved.reports.map((r) => ({
    ...r,
    position: r.position ?? fresh.reports.find((f) => f.id === r.id)?.position ?? KARACHI_CENTRE,
    history: r.history ?? backfillHistory(r, comments, now),
  }))
  return { ...saved, comments, citizens: add(saved.citizens, fresh.citizens), engagement: { ...fresh.engagement, ...saved.engagement }, reports: add(reports, fresh.reports), notifications: add(saved.notifications, fresh.notifications) }
}

export const newCitizen = (id: string, name: string, now: number): Citizen => ({
  id, name, bio: '', homeArea: null, followedAreas: [], interests: [], hideName: false, alerts: allAlerts, onboarded: false, joinedAt: now,
})

/** What a neighbour or a department might answer. Used only by the simulated live updates. */
export const simulatedReplies = [
  'Thanks for adding this. I will go past in the evening and take another photo.',
  'Same on our side of the road. I have asked my street to confirm it too.',
  'Good to know. I will pass it on to the neighbourhood group.',
]
/** Neighbours who confirm a new report during the demo. */
export const simulatedNeighbours = ['bilal', 'nadia', 'saad']
/** Everyone but the demo account answers a department by themselves. */
export const simulatedCitizens = citizenSeeds.map((c) => c.id).filter((id) => id !== DEMO_CITIZEN_ID)
export const simulatedOfficial = 'A crew is scheduled for this location today between 4 and 6 pm. We will post here when the work is done.'
