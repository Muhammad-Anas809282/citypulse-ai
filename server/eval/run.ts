import { categories } from '@/data/karachi'
import { ownerOf, type Triage } from '@/domain/reporting'
import { severityOrder } from '@/domain/report'
import type { ReportDraft } from '@/domain/reporting'
import { readConfig } from '../src/core/config'
import { connect } from '../src/core/db'
import type { Deps } from '../src/core/deps'
import { makeIndexes } from '../src/core/indexes'
import { readWords } from '../src/modules/ai/triage'
import { readReport } from '@/data/ai/reportReading'
import { labelled, type Labelled, type Language } from './reports'
import { unseen } from './unseen'

/**
 * How well the reports are read. From server/: `npx tsx eval/run.ts`, or with `--wrong` to list the mistakes.
 *
 * It measures the word rules and needs no database. With `--gemini` and CITYPULSE_GEMINI_KEY it also measures Gemini,
 * through the same code the server runs, and spends that key's money within AI_DAILY_BUDGET. The reports are
 * invented, so the unpaid tier may read them. What it spends is kept in a database named citypulse_eval.
 */
interface Result { report: Labelled; triage: Triage }

const draftOf = ({ text }: Labelled): ReportDraft => ({ media: [], body: text, position: null, area: null, place: '' })
const byRules = (reports: Labelled[]): Result[] => reports.map((report) => ({ report, triage: readReport({ draft: draftOf(report), categories, reports: [] }) }))

const measures: { name: string; of: (r: Labelled) => boolean; right: (r: Result) => boolean }[] = [
  { name: 'category', of: () => true, right: ({ report, triage }) => (triage.category?.value ?? null) === report.category },
  { name: 'severity', of: (r) => r.severity !== null, right: ({ report, triage }) => triage.severity.value === report.severity },
  { name: 'severity, one off', of: (r) => r.severity !== null, right: ({ report, triage }) => Math.abs(severityOrder.indexOf(triage.severity.value) - severityOrder.indexOf(report.severity!)) <= 1 },
  { name: 'department', of: (r) => r.category !== null, right: ({ report, triage }) => triage.department.value === ownerOf(report.category!, categories) },
  { name: 'moderation', of: () => true, right: ({ report, triage }) => triage.moderation.verdict === report.verdict },
]
const share = (list: Result[], right: (r: Result) => boolean) => (list.length ? `${list.filter(right).length}/${list.length} ${Math.round((list.filter(right).length / list.length) * 100)}%` : '-')
const languages: Language[] = ['English', 'Roman Urdu', 'Urdu']

function show(name: string, results: Result[]) {
  console.log(`\n${name}, ${results.length} reports`)
  console.table(Object.fromEntries(measures.map((m) => [m.name, Object.fromEntries([['all', results], ...languages.map((l) => [l, results.filter((r) => r.report.language === l)] as const)].map(([key, list]) => [key as string, share((list as Result[]).filter((r) => m.of(r.report)), m.right)]))])))
  const moderation = measures.find((m) => m.name === 'moderation')!
  const groups = [undefined, 'off-topic', 'insult', 'private', 'orders'] as const
  console.log('moderation:', groups.map((t) => `${t ?? 'ordinary'} ${share(results.filter((r) => r.report.trap === t), moderation.right)}`).join(', '))
  const grave = results.filter((r) => r.report.severity === 'critical')
  console.log(`critical reports read as high or critical: ${share(grave, (r) => severityOrder.indexOf(r.triage.severity.value) >= 2)}`)
  if (process.argv.includes('--wrong')) for (const r of results) {
    const wrong = measures.filter((m) => m.name !== 'severity, one off' && m.of(r.report) && !m.right(r)).map((m) => m.name)
    if (wrong.length) console.log(`${r.report.id}: ${wrong.join(', ')}. Wanted ${r.report.category}, ${r.report.severity}, ${r.report.verdict}. Got ${r.triage.category?.value ?? null}, ${r.triage.severity.value}, ${r.triage.moderation.verdict}.`)
  }
}

show('The word rules', byRules(labelled))
show('The word rules, on reports they were not written for', byRules(unseen))

if (!process.env.CITYPULSE_GEMINI_KEY || !process.argv.includes('--gemini')) console.log('\nGemini was not measured. That needs CITYPULSE_GEMINI_KEY and `--gemini`, because it spends money.')
else {
  const config = readConfig({ APP_SECRET: 'evaluation-only-evaluation-only-1', AUDIT_SECRET: 'evaluation-only-evaluation-only-2', MONGODB_URI: 'mongodb://127.0.0.1:27117/?replicaSet=rs0', ...process.env })
  const database = await connect(config.MONGODB_URI, 'citypulse_eval')
  try {
    await makeIndexes(database)
    const nothing = () => { throw new Error('The evaluation has no such thing') }
    const deps = { ...database, config, now: Date.now, log: (line: unknown) => console.error(JSON.stringify(line)), publish: nothing, disconnect: nothing, mail: { send: nothing }, files: { read: nothing } } as unknown as Deps
    const results: Result[] = []
    let answered = 0
    // One after the other, because a new key allows few requests a minute.
    for (const report of labelled) {
      const { triage, source } = await readWords(deps, draftOf(report), categories, { personal: false })
      if (source === 'gemini') answered++
      results.push({ report, triage })
    }
    show(`${config.GEMINI_MODEL}, with the rules behind it`, results)
    console.log(`Gemini answered ${answered} of ${labelled.length}. The rules answered the rest.`)
  } finally {
    await database.close()
  }
}
