import type { DrawnMedia, MediaAsset, Report } from '@/domain/types'

export interface EvidenceReading {
  /** `match`: looks repaired. `doubt`: looks unfinished. `person`: the model cannot tell. */
  verdict: 'match' | 'doubt' | 'person'
  text: string
  confidence: number | null
}

const drawn = (m: MediaAsset): m is DrawnMedia => m.source === undefined
const gone: Record<DrawnMedia['scene'], string> = {
  flood: 'the water is gone', manhole: 'the manhole is covered', signal: 'the signal is lit', waste: 'the garbage is gone', sparks: 'the wires are repaired',
  streetlight: 'the lights are on', leak: 'the leak has stopped', billboard: 'the frame is secured', cavein: 'the road is filled',
}

/** Simulated comparison of a repair photo with the citizen's. It only claims to see the drawn demo photos. */
export function readEvidence(report: Report, proof: MediaAsset[]): EvidenceReading | null {
  const [first] = proof
  if (!first) return null
  const before = report.media.find((m): m is DrawnMedia => drawn(m) && !m.fixed)
  if (!drawn(first) || !before) return { verdict: 'person', confidence: null, text: 'The simulated AI cannot read real photos. The citizen will compare yours with theirs.' }
  if (first.scene !== before.scene || first.seed !== before.seed) return { verdict: 'doubt', confidence: 0.81, text: 'This looks like a different place. Check that it is the right photo.' }
  return first.fixed ? { verdict: 'match', confidence: 0.93, text: `Same place, and ${gone[first.scene]}.` } : { verdict: 'doubt', confidence: 0.88, text: 'Same place, but the problem still shows. Take another photo once the work is done.' }
}
