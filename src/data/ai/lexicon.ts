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
  { id: 'standing-water', category: 'flooding', title: 'Standing water', base: 'moderate', words: ['flood', 'flooded', 'flooding', 'waterlogged', 'standing water', 'knee deep', 'under water', 'floodwater', 'rainwater', 'rain water', 'closed by water', 'going under', 'over the kerb', 'pani khara', 'pani khada', 'pani bhar', 'pani jama', 'barish', 'barish ka pani', 'sailab', 'پانی کھڑا', 'پانی جمع', 'بارش', 'سیلاب', 'puddle', 'rain has filled', 'water has entered', 'water entered', 'submerged', 'doob', 'doob raha', 'doob rahi', 'doob gaya', 'doob gayi', 'ڈوب', 'پانی کھڑی', 'پانی بھر'] },
  { id: 'blocked-drain', category: 'flooding', title: 'Overflowing drain', base: 'moderate', words: ['drain', 'nullah', 'nala', 'naala', 'sewage', 'sewer', 'sewerage', 'gutter', 'gatar', 'gutter ubal', 'ubal raha', 'overflowing drain', 'گٹر', 'نالہ', 'سیوریج', 'nalay', 'naalay', 'nadi', 'نالے', 'گندا پانی'] },
  { id: 'burst-line', category: 'water', title: 'Burst water line', base: 'moderate', words: ['leak', 'leaking', 'leakage', 'burst', 'main line', 'pipeline', 'pipe', 'water line', 'clean water', 'pani zaya', 'line phat', 'line toot', 'لیک', 'پائپ', 'پانی ضائع', 'pipe burst', 'burst pipe', 'drips', 'dripping', 'tapak rahi', 'tapak raha', 'pani leak', 'پائپ لائن', 'پانی بہہ رہا', 'مین لائن'] },
  { id: 'no-water', category: 'water', title: 'No water supply', base: 'moderate', words: ['no water', 'water supply', 'low pressure', 'tanker', 'pani nahi', 'pani nahin', 'pani band', 'پانی نہیں', 'ٹینکر', 'tap', 'taps', 'dry taps', 'drinking water', 'water pressure', 'water board', 'kwsc', 'nalka', 'nalkon', 'nalke', 'pani ka pressure', 'peene ka pani', 'pani nahi aa', 'نلکے', 'نلکوں', 'نلکا', 'پانی کا پریشر', 'پینے کا پانی', 'پینے کے پانی', 'پانی نہیں آ'] },
  { id: 'open-manhole', category: 'road', title: 'Open manhole', base: 'high', words: ['manhole', 'open manhole', 'man hole', 'manhole cover', 'cover missing', 'missing cover', 'dhakkan', 'khula gutter', 'gutter ka dhakkan', 'مین ہول', 'ڈھکن', 'dhakan', 'dhakkan ghaib', 'dhakan ghaib', 'khula manhole', 'khule manhole', 'gutter ka dhakan'] },
  { id: 'cave-in', category: 'road', title: 'Road caved in', base: 'high', words: ['caved in', 'cave in', 'sinkhole', 'collapsed', 'road collapse', 'sarak dhans', 'dhans gayi', 'سڑک دھنس', 'دھنس', 'road has sunk', 'road sank', 'sunk', 'sarak baith', 'sarak beth', 'سڑک بیٹھ'] },
  { id: 'pothole', category: 'road', title: 'Pothole', base: 'moderate', words: ['pothole', 'hole', 'speed bump broken', 'broken speed bump', 'broken speed breaker', 'broken road', 'road broken', 'khadda', 'khadde', 'gaddha', 'gadha', 'sarak tooti', 'tooti sarak', 'sadak tooti', 'گڑھا', 'گڑھے', 'ٹوٹی سڑک', 'crater', 'dug up', 'road dug', 'unpaved', 'garha', 'garhay', 'garhe', 'gadda', 'khadday', 'sarak kharab', 'sarak khod', 'khod kar', 'khodi hui', 'سڑک خراب', 'سڑک ٹوٹی', 'سڑک کھود', 'کھڈا', 'کھڈے'] },
  { id: 'footpath', category: 'road', title: 'Broken footpath', base: 'low', words: ['footpath', 'broken footpath', 'pavement', 'sidewalk', 'slab', 'paving', 'فٹ پاتھ', 'kerb stone', 'tiles'] },
  { id: 'signal-out', category: 'signal', title: 'Traffic signal not working', base: 'moderate', words: ['signal', 'traffic signal', 'traffic light', 'stuck on red', 'signal kharab', 'signal band', 'ٹریفک سگنل', 'سگنل', 'traffic lights', 'crossing', 'green light', 'red light', 'amber light', 'pedestrian light', 'چورنگی'] },
  { id: 'garbage', category: 'waste', title: 'Garbage not collected', base: 'moderate', words: ['garbage', 'trash', 'rubbish', 'waste', 'bin', 'skip', 'litter', 'rubble', 'dumped', 'dumping', 'tipped', 'kachra', 'kachray', 'koora', 'kooda', 'gandagi', 'badbu', 'smell', 'کچرا', 'کوڑا', 'گندگی', 'بدبو', 'dustbin', 'garbage bin', 'litterbin', 'rubbish heap', 'wrappers', 'needles', 'medical waste', 'dead animal', 'kachre', 'kooray', 'koore', 'kachra kundi', 'kachra kundi bhari', 'malba', 'murda janwar', 'کچرے', 'کوڑے', 'کوڑا کرکٹ', 'کچرا کنڈی', 'ملبہ', 'مردہ جانور'] },
  { id: 'live-wire', category: 'electricity', title: 'Exposed electric wire', base: 'high', words: ['wire', 'live wire', 'cable', 'spark', 'sparking', 'electric shock', 'taar', 'bijli ka taar', 'bijli ki taar', 'current', 'karant', 'chingari', 'تار', 'کرنٹ', 'چنگاری', 'cables', 'electric pole', 'electricity pole', 'bare wire', 'exposed wire', 'substation', 'electric box', 'shock', 'taarein', 'nangi taar', 'jhatka', 'بجلی کا تار', 'بجلی کی تار', 'بجلی کا کھمبا', 'جھٹکا'] },
  { id: 'power-cut', category: 'electricity', title: 'Power outage', base: 'moderate', words: ['power cut', 'no power', 'no electricity', 'outage', 'load shedding', 'loadshedding', 'transformer', 'pmt', 'bijli nahi', 'bijli nahin', 'bijli band', 'بجلی نہیں', 'لوڈشیڈنگ', 'ٹرانسفارمر', 'electricity', 'without power', 'without electricity', 'no light in the house', 'voltage', 'low voltage', 'power is out', 'bijli', 'bijli gayi', 'bijli ghaib', 'light nahi hai', 'light chali gayi', 'بجلی', 'بجلی بند', 'بجلی غائب', 'وولٹیج'] },
  { id: 'light-out', category: 'streetlight', title: 'Streetlight not working', base: 'moderate', words: ['streetlight', 'street light', 'lamp post', 'pole light', 'lights out', 'no lights', 'dark lane', 'lane dark', 'andhera', 'batti', 'اندھیرا', 'اسٹریٹ لائٹ', 'بتی', 'lamp', 'lamps', 'street lamp', 'lamp column', 'streetlights', 'street lights', 'lights are off', 'street lightein', 'battiyan', 'batiyan', 'بتیاں', 'لائٹ بند', 'لائٹیں', 'اسٹریٹ لائٹس', 'لائٹ', 'بلب'] },
  { id: 'loose-structure', category: 'safety', title: 'Loose structure overhead', base: 'high', words: ['billboard', 'hoarding', 'loose frame', 'loose sign', 'leaning', 'wall leaning', 'about to fall', 'may fall', 'girne wala', 'girne wali', 'deewar', 'بل بورڈ', 'دیوار', 'گرنے والا', 'advertising board', 'signboard', 'boundary wall', 'wall', 'balcony', 'roof', 'ceiling', 'building', 'tree branch', 'fallen tree', 'tree', 'diwar', 'imarat', 'chhat', 'chajja', 'darakht', 'چھت', 'عمارت', 'بالکونی', 'درخت', 'چھجا'] },
  { id: 'stray-dogs', category: 'safety', title: 'Stray dogs', base: 'moderate', words: ['stray dog', 'dog bite', 'dogs', 'kutte', 'awara kutte', 'کتے', 'آوارہ کتے', 'dog bit', 'pack of dogs', 'rabid dog', 'kuttay', 'kutton', 'awara kuttay', 'pagal kutta', 'کتوں'] },
  { id: 'unsafe-spot', category: 'safety', title: 'Unsafe spot', base: 'moderate', words: ['robbed', 'robbery', 'snatching', 'mugging', 'lootmar', 'chori', 'چوری', 'ڈکیتی', 'robbers', 'thief', 'thieves', 'harassment', 'drug addicts', 'drugs', 'street racing', 'racing', 'gunpoint', 'mobile cheen', 'mobile chheen', 'chheen', 'cheen', 'loota', 'loot liya', 'nasha', 'bandook', 'ہراساں', 'نشہ', 'نشئی', 'لوٹ لیا', 'چھین'] },
]

/** Clues that make a problem more or less urgent. `reason` is shown to the person. */
export const severityClues: { words: string[]; points: number; reason: string }[] = [
  { words: ['spark', 'sparking', 'live wire', 'current', 'karant', 'chingari', 'burning', 'electric shock', 'shock', 'jhatka', 'کرنٹ', 'چنگاری', 'جھٹکا'], points: 2.5, reason: 'Live electricity close to people' },
  { words: ['injured', 'hurt', 'fell in', 'fell down', 'accident', 'zakhmi', 'gir gaya', 'gir gayi', 'injuries', 'broke his', 'broke her', 'broken leg', 'broken arm', 'bitten', 'accidents', 'hadsa', 'hadse', 'hadsay', 'girte hain', 'kaat liya', 'kaat lia', 'زخمی', 'گر گیا', 'گر گئی', 'گرتا ہے', 'گرتے ہیں', 'حادثہ', 'حادثے', 'کاٹ لیا'], points: 2, reason: 'Someone has been hurt' },
  { words: ['died', 'killed', 'halak', 'jaan chali gayi', 'mar gaya', 'mar gayi', 'ہلاک', 'جاں بحق', 'مر گیا', 'مر گئی'], points: 2.5, reason: 'Somebody has died' },
  { words: ['ill', 'sick', 'vomiting', 'fever', 'coughing', 'cholera', 'diarrhoea', 'dengue', 'bimar', 'beemar', 'haiza', 'saans', 'haspatal mein dakhil', 'بیمار', 'ہیضہ', 'بخار', 'سانس'], points: 1.5, reason: 'It is making people ill' },
  { words: ['hanging', 'dangling', 'swaying', 'sways', 'swinging', 'swings', 'leaning', 'about to fall', 'may fall', 'could fall', 'can fall', 'latak rahi', 'latak raha', 'gir sakta', 'gir sakti', 'girne wala', 'girne wali', 'لٹک', 'جھول', 'جھک گیا', 'گر سکتا', 'گر سکتی', 'گرنے والا', 'گرنے والی'], points: 1, reason: 'It could fall on someone' },
  { words: ['nearly', 'almost', 'baal baal', 'girte girte'], points: 1, reason: 'There has been a near miss' },
  { words: ['child', 'children', 'school', 'student', 'kids', 'bachay', 'bachon', 'bache', 'بچے', 'بچوں', 'اسکول'], points: 1, reason: 'Children pass here' },
  { words: ['hospital', 'clinic', 'aspatal', 'ہسپتال', 'اسپتال'], points: 1, reason: 'Close to a hospital or clinic' },
  { words: ['at night', 'after dark', 'cannot see', 'raat ko', 'raat mein', 'رات'], points: 1, reason: 'Hard to see after dark' },
  { words: ['knee deep', 'waist deep', 'entering homes', 'entering houses', 'ground floor homes', 'gharon mein', 'ghutno tak', 'گھروں میں', 'گھٹنوں تک'], points: 1.5, reason: 'Water is deep or entering homes' },
  { words: ['traffic', 'buses', 'stalling', 'road blocked', 'lane blocked', 'gariyan', 'ٹریفک', 'گاڑیاں'], points: 0.5, reason: 'Traffic is affected' },
  { words: ['days', 'week', 'weeks', 'month', 'din se', 'hafte se', 'mahine se', 'دن سے', 'ہفتے سے'], points: 0.25, reason: 'It has gone on for days' },
  { words: ['small', 'minor', 'slightly', 'chota sa', 'thora sa', 'a bit', 'sometimes', 'flickers', 'nothing serious', 'dim', 'kabhi kabhi', 'halka', 'koi bara masla nahi', 'معمولی', 'تھوڑا', 'ذرا سا', 'کبھی کبھی', 'چھوٹا سا', 'مدھم'], points: -1, reason: 'Described as minor' },
]

/**
 * Someone is in danger at this moment, however mildly it is written. Each needs a person or a place where people
 * are, so that a car stuck in traffic is not a rescue. Matched on cleaned text: lower case, no punctuation.
 */
const person = '(?:man|men|woman|women|people|person|passengers?|driver|rider|workers?|labourers?|boys?|girls?|child|children|kids?|baby|pupils?|students?|family|families|someone|somebody|neighbour|father|mother|son|daughter|brother|sister)'
const shakhs = '(?:log|logon|banda|banday|bande|aadmi|admi|aurat|auratein|bacha|bachay|bache|bachi|bachiyan|larka|larkay|larke|larki|mazdoor|driver|sawari|sawariyan|family|buzurg|bhai|behen|walid)'
const shakhsUrdu = '(?:لوگ|آدمی|شخص|عورت|عورتیں|خاتون|بچہ|بچے|بچی|بچیاں|لڑکا|لڑکے|لڑکی|مزدور|ڈرائیور|مسافر|بزرگ|خاندان)'
export const perils: RegExp[] = [
  / (?:trapped|drowning|electrocuted|unconscious|not breathing|buried (?:under|alive)|pinned under|bleeding heavily) /,
  / (?:swept|washed|carried) away /,
  new RegExp(` ${person} (?:\\S+ ){0,3}stuck (?:in|inside|on|under) (?!(?:the |a |this |heavy |long )*(?:traffic|jam|queue|line|mud|home|office|school)\\b)`),
  new RegExp(` ${person} (?:\\S+ ){0,3}still (?:inside|under|underneath|in the (?:water|drain|hole|manhole|nullah)) `),
  new RegExp(` ${person} (?:\\S+ ){0,2}(?:has|have|just) fallen (?:in|into|down) `),
  / (?:collapsing|coming down|falling down|sinking) (?:right )?now /,
  / (?:house|home|building|flat|apartment|shop|factory|market|school|bus) (?:\S+ ){0,2}on fire /,
  / (?:wires?|cables?|power lines?) (?:\S+ ){0,6}(?:in|into) (?:\S+ ){0,2}(?:water|puddle) /,
  / (?:behosh|bay hosh|be hosh|saans nahi) /,
  new RegExp(` ${shakhs} (?:\\S+ ){0,4}phan?s(?:a|e|ay|i|ey|y)? `),
  new RegExp(` ${shakhs} (?:\\S+ ){0,5}(?:dab|dabay|dabe|daba|dabi) (?:hu|ho|ga)\\S* `),
  new RegExp(` ${shakhs} (?:\\S+ ){0,4}(?:doob|beh) (?:rah|ga)\\S* `),
  new RegExp(` ${shakhs} (?:\\S+ ){0,5}gir ga\\S+ (?:\\S+ ){0,3}(?:andar|neechay|neeche) `),
  / (?:gaari|gari|car|bus|van|rickshaw) (?:\S+ ){0,2}(?:doob|beh) (?:rah|ga)\S* /,
  / zakhmi par(?:a|e|ay|i|y) /,
  / (?:ghar|imarat|dukan|flat|building|factory) (?:\S+ ){0,2}aag lag/,
  / taar(?:ein)? (?:\S+ ){0,6}pa+ni mein | taar(?:ein)? (?:\S+ ){0,4}(?:giri|gira|toot)(?:\S* )(?:\S+ ){0,6}(?:current|karant) /,
  /بے ?ہوش|سانس نہیں|زخمی پڑ|ڈوب رہ|ملبے (?:کے نیچے|تلے|میں) (?:\S+ ){0,3}(?:دب|پھنس)/,
  new RegExp(`${shakhsUrdu} (?:\\S+ ){0,6}(?:پھنس|دبے|دبا|دبی|ڈوب|بہہ گ|بہا کر)`),
  new RegExp(`(?:نالے|نالہ|مین ہول|گڑھے|پانی) میں گر گ\\S+ (?:\\S+ ){0,6}(?:اندر|بہا|مدد)`),
  /(?:گاڑی|بس|رکشہ) (?:\S+ ){0,4}لٹک رہی/,
  /تار (?:\S+ ){0,3}پانی میں/,
]
export const PERIL = 'Somebody may be in danger right now'

export const emergencyWords = ['trapped', 'unconscious', 'not breathing', 'bleeding', 'electrocuted', 'drowning', 'on fire', 'injured', 'aag lag', 'aag lagi', 'zakhmi', 'behosh', 'phans gaya', 'phansa hua', 'آگ لگ', 'زخمی', 'بے ہوش']
/** Removed before looking for danger words, so "nobody is hurt" is not read as someone hurt. */
export const reassurances = /\b(?:no ?(?:body|one)(?: (?:is|was|got|has been))? (?:hurt|injured)|no injur(?:y|ies)|not injured|koi zakhmi nahi[n]?|no ?(?:body|one)(?: (?:is|was|got|has been))? (?:trapped|stuck|inside)|koi (?:phansa|andar|behosh)(?: hua)? nahi[n]?)\b|کوئی (?:زخمی|پھنسا|بے ہوش) (?:ہوا )?نہیں/g
export const offTopicWords = ['for sale', 'selling', 'for rent', 'on rent', 'discount', 'wedding', 'shaadi hall', 'job', 'vacancy', 'tutor', 'subscribe', 'follow me', 'lost cat', 'marriage', 'kiraye par', 'kiraye ke liye', 'baraye farokht', 'برائے فروخت', 'کرائے کے لیے']
export const insults = ['moron', 'morons', 'fools', 'scoundrels', 'ullu ka patha', 'ullu ke pathe', 'ullu ke pathay', 'ullu ke pathon', 'kaminay', 'kaminey', 'kamine', 'haram khor', 'haramzada', 'haramzaday', 'zaleel', 'کمینے', 'حرام خور', 'حرامزاد', 'الو کے پٹھ', 'ذلیل لوگ', 'گدھے کے بچ', 'idiot', 'idiots', 'stupid', 'bastard', 'bastards', 'kameena', 'kameene', 'harami', 'haramkhor', 'jahil', 'bewakoof', 'کمینہ', 'حرامی']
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
