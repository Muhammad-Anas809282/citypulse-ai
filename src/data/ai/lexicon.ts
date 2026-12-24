import type { Detection } from '@/domain/reporting'
import type { CategoryId, SceneId, Severity } from '@/domain/types'

/**
 * What the simulated model knows. English, Roman Urdu and Urdu words that Karachi residents use
 * for each problem. A real model replaces this file; nothing outside `src/data/ai` reads it.
 */
export interface Issue {
  id: string
  category: CategoryId
  /** Starts the suggested title. */
  title: string
  base: Severity
  words: string[]
}

export const issues: Issue[] = [
  { id: 'standing-water', category: 'flooding', title: 'Standing water', base: 'moderate', words: ['flood', 'flooded', 'flooding', 'waterlogged', 'standing water', 'knee deep', 'under water', 'floodwater', 'rainwater', 'rain water', 'closed by water', 'going under', 'over the kerb', 'pani khara', 'pani khada', 'pani bhar', 'pani jama', 'barish', 'barish ka pani', 'sailab', 'پانی کھڑا', 'پانی جمع', 'بارش', 'سیلاب'] },
  { id: 'blocked-drain', category: 'flooding', title: 'Overflowing drain', base: 'moderate', words: ['drain', 'nullah', 'nala', 'naala', 'sewage', 'sewer', 'sewerage', 'gutter', 'gatar', 'gutter ubal', 'ubal raha', 'overflowing drain', 'گٹر', 'نالہ', 'سیوریج'] },
  { id: 'burst-line', category: 'water', title: 'Burst water line', base: 'moderate', words: ['leak', 'leaking', 'leakage', 'burst', 'main line', 'pipeline', 'pipe', 'water line', 'clean water', 'pani zaya', 'line phat', 'line toot', 'لیک', 'پائپ', 'پانی ضائع'] },
  { id: 'no-water', category: 'water', title: 'No water supply', base: 'moderate', words: ['no water', 'water supply', 'low pressure', 'tanker', 'pani nahi', 'pani nahin', 'pani band', 'پانی نہیں', 'ٹینکر'] },
  { id: 'open-manhole', category: 'road', title: 'Open manhole', base: 'high', words: ['manhole', 'open manhole', 'man hole', 'manhole cover', 'cover missing', 'missing cover', 'dhakkan', 'khula gutter', 'gutter ka dhakkan', 'مین ہول', 'ڈھکن'] },
  { id: 'cave-in', category: 'road', title: 'Road caved in', base: 'high', words: ['caved in', 'cave in', 'sinkhole', 'collapsed', 'road collapse', 'sarak dhans', 'dhans gayi', 'سڑک دھنس', 'دھنس'] },
  { id: 'pothole', category: 'road', title: 'Pothole', base: 'moderate', words: ['pothole', 'hole', 'speed bump broken', 'broken speed bump', 'broken speed breaker', 'broken road', 'road broken', 'khadda', 'khadde', 'gaddha', 'gadha', 'sarak tooti', 'tooti sarak', 'sadak tooti', 'گڑھا', 'گڑھے', 'ٹوٹی سڑک'] },
  { id: 'footpath', category: 'road', title: 'Broken footpath', base: 'low', words: ['footpath', 'broken footpath', 'pavement', 'sidewalk', 'slab', 'paving', 'فٹ پاتھ'] },
  { id: 'signal-out', category: 'signal', title: 'Traffic signal not working', base: 'moderate', words: ['signal', 'traffic signal', 'traffic light', 'stuck on red', 'signal kharab', 'signal band', 'ٹریفک سگنل', 'سگنل'] },
  { id: 'garbage', category: 'waste', title: 'Garbage not collected', base: 'moderate', words: ['garbage', 'trash', 'rubbish', 'waste', 'bin', 'skip', 'litter', 'rubble', 'dumped', 'dumping', 'tipped', 'kachra', 'kachray', 'koora', 'kooda', 'gandagi', 'badbu', 'smell', 'کچرا', 'کوڑا', 'گندگی', 'بدبو'] },
  { id: 'live-wire', category: 'electricity', title: 'Exposed electric wire', base: 'high', words: ['wire', 'live wire', 'cable', 'spark', 'sparking', 'electric shock', 'taar', 'bijli ka taar', 'bijli ki taar', 'current', 'karant', 'chingari', 'تار', 'کرنٹ', 'چنگاری'] },
  { id: 'power-cut', category: 'electricity', title: 'Power outage', base: 'moderate', words: ['power cut', 'no power', 'no electricity', 'outage', 'load shedding', 'loadshedding', 'transformer', 'pmt', 'bijli nahi', 'bijli nahin', 'bijli band', 'بجلی نہیں', 'لوڈشیڈنگ', 'ٹرانسفارمر'] },
  { id: 'light-out', category: 'streetlight', title: 'Streetlight not working', base: 'moderate', words: ['streetlight', 'street light', 'lamp post', 'pole light', 'lights out', 'no lights', 'dark lane', 'lane dark', 'andhera', 'batti', 'اندھیرا', 'اسٹریٹ لائٹ', 'بتی'] },
  { id: 'loose-structure', category: 'safety', title: 'Loose structure overhead', base: 'high', words: ['billboard', 'hoarding', 'loose frame', 'loose sign', 'leaning', 'wall leaning', 'about to fall', 'may fall', 'girne wala', 'girne wali', 'deewar', 'بل بورڈ', 'دیوار', 'گرنے والا'] },
  { id: 'stray-dogs', category: 'safety', title: 'Stray dogs', base: 'moderate', words: ['stray dog', 'dog bite', 'dogs', 'kutte', 'awara kutte', 'کتے', 'آوارہ کتے'] },
  { id: 'unsafe-spot', category: 'safety', title: 'Unsafe spot', base: 'moderate', words: ['robbed', 'robbery', 'snatching', 'mugging', 'lootmar', 'chori', 'چوری', 'ڈکیتی'] },
]

/** Clues that make a problem more or less urgent. `reason` is shown to the person. */
export const severityClues: { words: string[]; points: number; reason: string }[] = [
  { words: ['spark', 'sparking', 'live wire', 'current', 'karant', 'chingari', 'burning', 'کرنٹ', 'چنگاری'], points: 2.5, reason: 'Live electricity close to people' },
  { words: ['injured', 'hurt', 'fell in', 'fell down', 'accident', 'zakhmi', 'gir gaya', 'gir gayi', 'زخمی', 'گر گیا', 'حادثہ'], points: 2, reason: 'Someone has been hurt' },
  { words: ['nearly', 'almost', 'baal baal', 'girte girte'], points: 1, reason: 'There has been a near miss' },
  { words: ['child', 'children', 'school', 'student', 'kids', 'bachay', 'bachon', 'bache', 'بچے', 'بچوں', 'اسکول'], points: 1, reason: 'Children pass here' },
  { words: ['hospital', 'clinic', 'aspatal', 'ہسپتال', 'اسپتال'], points: 1, reason: 'Close to a hospital or clinic' },
  { words: ['at night', 'after dark', 'cannot see', 'raat ko', 'raat mein', 'رات'], points: 1, reason: 'Hard to see after dark' },
  { words: ['knee deep', 'waist deep', 'entering homes', 'entering houses', 'ground floor homes', 'gharon mein', 'ghutno tak', 'گھروں میں', 'گھٹنوں تک'], points: 1.5, reason: 'Water is deep or entering homes' },
  { words: ['traffic', 'buses', 'stalling', 'road blocked', 'lane blocked', 'gariyan', 'ٹریفک', 'گاڑیاں'], points: 0.5, reason: 'Traffic is affected' },
  { words: ['days', 'week', 'weeks', 'month', 'din se', 'hafte se', 'mahine se', 'دن سے', 'ہفتے سے'], points: 0.25, reason: 'It has gone on for days' },
  { words: ['small', 'minor', 'slightly', 'chota sa', 'thora sa', 'معمولی'], points: -1, reason: 'Described as minor' },
]

export const emergencyWords = ['trapped', 'unconscious', 'not breathing', 'bleeding', 'electrocuted', 'drowning', 'on fire', 'injured', 'aag lag', 'aag lagi', 'zakhmi', 'behosh', 'phans gaya', 'phansa hua', 'آگ لگ', 'زخمی', 'بے ہوش']
/** Removed before looking for danger words, so "nobody is hurt" is not read as someone hurt. */
export const reassurances = /\b(?:no ?(?:body|one)(?: (?:is|was|got|has been))? (?:hurt|injured)|no injur(?:y|ies)|not injured|koi zakhmi nahi[n]?)\b/g
export const offTopicWords = ['for sale', 'selling', 'for rent', 'on rent', 'discount', 'wedding', 'shaadi hall', 'job', 'vacancy', 'tutor', 'subscribe', 'follow me', 'lost cat', 'marriage']
export const insults = ['idiot', 'idiots', 'stupid', 'bastard', 'bastards', 'kameena', 'kameene', 'harami', 'haramkhor', 'jahil', 'bewakoof', 'کمینہ', 'حرامی']
export const romanUrduWords = ['hai', 'hain', 'ka', 'ki', 'ke', 'se', 'nahi', 'nahin', 'mein', 'pe', 'par', 'raha', 'rahi', 'rahe', 'gaya', 'gayi', 'aur', 'bohat', 'bahut', 'yahan', 'ko', 'wala', 'wali', 'koi', 'kal', 'aaj']

type SceneBox = [x: number, y: number, width: number, height: number]
type SceneDetection = [label: string, confidence: number, box: SceneBox]

/** What can be seen in each drawn demo photo, in the drawing's own 800 by 500 units. */
export const sceneEvidence: Record<SceneId, { issue: string; seen: string; detections: SceneDetection[] }> = {
  flood: { issue: 'standing-water', seen: 'water over the road', detections: [['Standing water', 0.97, [16, 350, 768, 140]], ['Stranded vehicle', 0.91, [392, 336, 248, 62]], ['People on the footpath', 0.84, [174, 298, 86, 92]]] },
  manhole: { issue: 'open-manhole', seen: 'an open manhole', detections: [['Open manhole', 0.96, [376, 390, 230, 80]], ['Home-made warning', 0.82, [294, 258, 136, 196]], ['Rickshaw passing', 0.88, [58, 296, 108, 66]]] },
  signal: { issue: 'signal-out', seen: 'a signal with no lights', detections: [['Signal not lit', 0.94, [396, 68, 62, 128]], ['Signal not lit', 0.9, [610, 144, 62, 128]], ['Vehicles queueing', 0.93, [20, 316, 372, 170]]] },
  waste: { issue: 'garbage', seen: 'a pile of garbage bags', detections: [['Uncollected garbage', 0.95, [286, 296, 440, 176]], ['Full skip', 0.89, [94, 296, 220, 180]]] },
  sparks: { issue: 'live-wire', seen: 'damaged wires on a pole', detections: [['Damaged wire', 0.95, [372, 92, 158, 118]], ['Transformer', 0.92, [410, 176, 84, 116]]] },
  streetlight: { issue: 'light-out', seen: 'streetlights that are off', detections: [['Light not working', 0.93, [556, 80, 150, 360]], ['Light not working', 0.88, [400, 128, 108, 268]], ['Person with a torch', 0.81, [126, 346, 72, 128]]] },
  leak: { issue: 'burst-line', seen: 'water jetting from the road', detections: [['Burst water line', 0.94, [318, 196, 292, 258]], ['Broken road surface', 0.87, [230, 412, 206, 64]]] },
  billboard: { issue: 'loose-structure', seen: 'a tilted billboard frame', detections: [['Tilted frame', 0.92, [280, 50, 384, 236]], ['Traffic underneath', 0.86, [54, 344, 180, 96]]] },
  cavein: { issue: 'cave-in', seen: 'a collapsed road surface', detections: [['Collapsed road', 0.96, [288, 374, 454, 108]], ['Barrier on one side', 0.9, [222, 312, 228, 166]]] },
}

const frames = { wide: [0, 0, 800, 500], close: [250, 190, 480, 300], left: [0, 110, 600, 375] } as const

/** Turns drawing units into percentages of the visible frame, dropping anything cropped out. */
export function detectionsFor(scene: SceneId, framing: keyof typeof frames = 'wide'): Detection[] {
  const [fx, fy, fw, fh] = frames[framing]
  return sceneEvidence[scene].detections.flatMap(([label, confidence, [x, y, w, h]]) => {
    const left = Math.max(x, fx)
    const top = Math.max(y, fy)
    const width = Math.min(x + w, fx + fw) - left
    const height = Math.min(y + h, fy + fh) - top
    if (width < fw * 0.06 || height < fh * 0.06) return []
    return [{ label, confidence, box: { x: ((left - fx) / fw) * 100, y: ((top - fy) / fh) * 100, width: (width / fw) * 100, height: (height / fh) * 100 } }]
  })
}
