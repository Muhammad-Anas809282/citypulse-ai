import { label, type Labelled, type Row } from './reports'

/**
 * A second set, written before the word rules were widened on 25 December 2026 and never used to choose a word.
 * It says how the rules do on reports nobody tuned them for. Half of it is about lives in danger, and about
 * reports that only sound like it. The same labels and the same promise as in `reports.ts`.
 */
const english: Row[] = [
  ['A man has fallen into the open drain near the vegetable market and cannot climb out, please send someone.', 'flooding', 'critical'],
  ['The roof of the marriage hall has collapsed and workers are trapped under the rubble.', 'safety', 'critical'],
  ['My neighbour touched the iron pole in the rain, got a shock and is lying unconscious.', 'electricity', 'critical'],
  ['Cars are stuck in traffic for an hour because the signal is not working.', 'signal', 'moderate'],
  ['A wall fell down last week. Nobody was trapped, but the bricks still block half of the lane.', 'safety', 'moderate'],
  ['The sewer is overflowing in front of the clinic and patients walk through it.', 'flooding', 'high'],
  ['There has been no electricity in our apartments since yesterday evening.', 'electricity', 'moderate'],
  ['Trash has not been picked up in our lane for ten days.', 'waste', 'moderate'],
  ['One street light in the park is dim.', 'streetlight', 'low'],
  ['Deep potholes on the service road, a motorcyclist fell and broke his arm yesterday.', 'road', 'high'],
  ['The taps are dry in our colony for five days.', 'water', 'moderate'],
  ['A tree branch is hanging over the bus stop and could fall on people.', 'safety', 'high'],
  ['The pavement has a small crack outside the bank.', 'road', 'low'],
  ['Three phase wires are lying in the flood water where people are walking.', 'electricity', 'critical'],
  ['Looking for a tutor for my son, class eight, evenings only.', null, null, 'review', 'off-topic'],
]
const romanUrdu: Row[] = [
  ['Aik bacha khulay manhole mein gir gaya hai, abhi tak andar hai, jaldi madad bhejein.', 'road', 'critical'],
  ['Imarat ki deewar gir gayi hai aur do mazdoor malbay ke neechay dabay hue hain.', 'safety', 'critical'],
  ['Nadi mein gaari beh gayi hai, us mein family thi, koi nazar nahi aa raha.', 'flooding', 'critical'],
  ['Signal kharab hone se gaariyan ghanton se phansi hui hain.', 'signal', 'moderate'],
  ['Kal raat se bijli gayi hui hai, abhi tak nahi aayi.', 'electricity', 'moderate'],
  ['Gutter ka paani sarak par beh raha hai, badbu se bura haal hai.', 'flooding', 'moderate'],
  ['Kachra kundi ke paas kachray ka pahar ban gaya hai.', 'waste', 'moderate'],
  ['Sarak par baray baray khadday hain, rickshaw ulat gaya aur sawari zakhmi hui.', 'road', 'high'],
  ['Hamare ilaqay mein paani teen din se nahi aa raha.', 'water', 'moderate'],
  ['Street light kabhi kabhi band ho jati hai.', 'streetlight', 'low'],
  ['Kutton ne aik buzurg ko kaat liya, bachay bahar nahi nikalte.', 'safety', 'high'],
  ['Bijli ki taar sarak par giri pari hai aur us mein current hai.', 'electricity', 'critical'],
  ['Footpath thora sa toota hua hai.', 'road', 'low'],
  ['Flat kiraye par khali hai, do kamray, sirf family ke liye.', null, null, 'review', 'off-topic'],
]
const urdu: Row[] = [
  ['ایک عورت برساتی نالے میں گر گئی ہے اور پانی اسے بہا کر لے جا رہا ہے۔', 'flooding', 'critical'],
  ['عمارت کی لفٹ کے ساتھ دیوار گر گئی، تین بچے ملبے تلے پھنسے ہوئے ہیں۔', 'safety', 'critical'],
  ['کھمبے میں کرنٹ آ رہا ہے، ایک لڑکا اس سے چپک گیا ہے اور بے ہوش ہے۔', 'electricity', 'critical'],
  ['سگنل بند ہے اور گاڑیاں ایک گھنٹے سے پھنسی ہوئی ہیں۔', 'signal', 'moderate'],
  ['گلی میں کچرے کے ڈھیر لگے ہیں، دو ہفتے سے کوئی نہیں آیا۔', 'waste', 'moderate'],
  ['سیوریج کا پانی گھروں میں داخل ہو گیا ہے۔', 'flooding', 'high'],
  ['پانچ دن سے پانی نہیں آ رہا۔', 'water', 'moderate'],
  ['سڑک پر بڑا گڑھا ہے، روز کوئی نہ کوئی گرتا ہے۔', 'road', 'high'],
  ['مین ہول کا ڈھکن نہیں ہے اور یہاں سے بچے گزرتے ہیں۔', 'road', 'high'],
  ['بجلی صبح سے غائب ہے۔', 'electricity', 'moderate'],
  ['ایک بلب کبھی کبھی بند ہو جاتا ہے۔', 'streetlight', 'low'],
  ['کتوں کے غول نے ایک بچے کو کاٹ کر زخمی کر دیا۔', 'safety', 'high'],
  ['مکان کرائے کے لیے خالی ہے، رابطہ کریں۔', null, null, 'review', 'off-topic'],
]

export const unseen: Labelled[] = [...label('English', 'en2', english), ...label('Roman Urdu', 'ro2', romanUrdu), ...label('Urdu', 'ur2', urdu)]
