import type { StoryStep } from '@/domain/story'
import type { Role } from '@/domain/types'

/**
 * The words of the guided demo. What they say about this report is checked against the platform's own rules in
 * tests/story.test.ts, so a changed rule cannot quietly make one of them untrue.
 */
export const story: StoryStep[] = [
  { id: 'discover', part: 'citizen', seconds: 10, title: 'Ayesha finds an open manhole', says: 'She walks to the school where she teaches. This morning a cover is missing in the bus lane on University Road.' },
  { id: 'evidence', part: 'citizen', seconds: 19, title: 'She takes a photo and says what is wrong', says: 'One photo and three sentences are enough. The pin goes where the photo was taken.' },
  { id: 'moderate', part: 'citizen', seconds: 11, title: 'The AI reads it before anyone else', says: 'It looks for phone numbers, for insults, and for things that are not a city problem. This report passes all three checks.' },
  { id: 'classify', part: 'citizen', seconds: 10, title: 'It names the problem and how serious it is', says: 'Road damage, and critical: there was a near miss, children pass here, and it is hard to see after dark.' },
  { id: 'duplicates', part: 'citizen', seconds: 11, title: 'It looks for the same problem nearby', says: 'Another open manhole was reported less than 400 metres away. Ayesha has confirmed that one herself, so she knows hers is different.' },
  { id: 'assign', part: 'citizen', seconds: 11, title: 'The report goes to KMC', says: 'Roads belong to the municipal corporation. Within seconds the report has a number, a deadline and an owner.' },
  { id: 'feed', part: 'citizen', seconds: 10, title: 'Her neighbours can see it', says: 'It is at the top of the community feed, where they can confirm it, follow it and talk about it.' },
  { id: 'map', part: 'citizen', seconds: 10, title: 'It is on the city map', says: 'The same report as a place, beside the floods, traffic and road works around it.' },
  { id: 'commute', part: 'citizen', seconds: 17, title: 'Her own way to school changes', says: 'Smart commute finds the manhole on her usual walk and sends her by another road. A little longer, and safer.' },
  { id: 'receive', part: 'official', seconds: 10, title: 'KMC has it on its desk', says: 'Now we are Nasreen Akhtar, who looks after roads at KMC. The AI has scored how urgent it is, and shows why.' },
  { id: 'officer', part: 'official', seconds: 13, title: 'She sends the right crew', says: 'Officers are ranked by trade, free time and distance. The best match is already chosen.' },
  { id: 'proof', part: 'official', seconds: 21, title: 'The crew shows that it is fixed', says: 'They tick off the work and add a photo. The AI compares it with Ayesha’s, but it cannot close the report.' },
  { id: 'notify', part: 'citizen', seconds: 8, title: 'Ayesha hears about it', says: 'We are Ayesha again. KMC says the manhole is covered, and asks whether she agrees.' },
  { id: 'confirm', part: 'citizen', seconds: 9, title: 'She has the last word', says: 'Only the person who reported a problem can close it. She compares the two photos, and agrees.' },
  { id: 'figures', part: 'admin', seconds: 10, title: 'The city’s numbers move', says: 'Sana Baloch looks after the whole platform. The repair counts at once, in the figures and in the City Pulse Score.' },
]

/** The three people of the story, as the guide introduces them. */
export const storyParts: Record<Role, { name: string; who: string }> = {
  citizen: { name: 'Ayesha Siddiqui', who: 'Citizen' },
  official: { name: 'Nasreen Akhtar', who: 'Official at KMC' },
  admin: { name: 'Sana Baloch', who: 'Administrator' },
}
