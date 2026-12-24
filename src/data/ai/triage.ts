import type { Triage } from '@/domain/reporting'
import { readReport, triageStages, type AnsweredBy, type TriageInput, type TriageStage } from './reportReading'
import { streamed } from './stream'

export * from './reportReading'

/** The door to the model. Gemini, behind an Express route, can implement the same call. */
export interface TriageService {
  /** `onStage` fires as each part of the answer arrives. Aborting the signal rejects the promise. */
  analyse(input: TriageInput, options: { signal: AbortSignal; onStage: (done: TriageStage, soFar: Triage) => void }): Promise<Triage>
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason)
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason) }, { once: true })
  })

/** Reads at once, then hands over each part with a pause, the way a streamed answer would arrive. */
const pace: Record<TriageStage, number> = { read: 900, moderate: 850, classify: 1100, severity: 850, duplicates: 950, department: 700 }

const simulated: TriageService = {
  async analyse(input, { signal, onStage }) {
    const triage = readReport(input)
    for (const stage of triageStages) {
      await wait(pace[stage], signal)
      onStage(stage, triage)
    }
    return triage
  },
}

/** An answer the server has kept, with the draft it was about. A report is made from that, so it is sent by its id alone. */
export type KeptTriage = Triage & { triageId: string; source: AnsweredBy }

/** The server says how far it is while it reads, so the steps on screen are real. It works out the categories and the reports nearby by itself. */
const onServer: TriageService = {
  async analyse({ draft: { media, body, position, area, place } }, { signal, onStage }): Promise<KeptTriage> {
    type Line = { stage: TriageStage; triage: Triage } | { triageId: string; triage: Triage; source: AnsweredBy } | { code: string; message: string }
    for await (const line of streamed<Line>('/ai/triage', { media, body, position, area, place }, signal)) {
      if ('stage' in line) onStage(line.stage, line.triage)
      else if ('triageId' in line) return { ...line.triage, triageId: line.triageId, source: line.source }
      else throw new Error(line.message)
    }
    throw new Error('The check stopped before it was finished.')
  },
}
export const triageService: TriageService = import.meta.env.VITE_DATA_MODE === 'live' ? onServer : simulated
