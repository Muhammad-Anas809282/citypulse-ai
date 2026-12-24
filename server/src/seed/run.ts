import { parseArgs } from 'node:util'
import { readConfig } from '../core/config'
import { connect } from '../core/db'
import type { Deps } from '../core/deps'
import { createFirstAdmin, demoRefusal, seedDemo, seedReference } from './index'

const usage = `Usage, from the repository's folder:
  npm --prefix server run seed -- reference
  npm --prefix server run seed -- demo
  npm --prefix server run seed -- admin --staff-no CP-0001 --name "Full Name" --email name@your.domain`

async function main(): Promise<void> {
  const { positionals: [what], values } = parseArgs({ allowPositionals: true, options: { 'staff-no': { type: 'string' }, name: { type: 'string' }, email: { type: 'string' } } })
  if (what !== 'reference' && what !== 'demo' && what !== 'admin') throw new Error(usage)
  // `server/.env` when there is one. Settings that are already set win.
  try { process.loadEnvFile() } catch { /* No file. The environment has everything. */ }
  const config = readConfig(process.env)
  const database = await connect(config.MONGODB_URI, config.MONGODB_DB)
  const nothing = async (): Promise<never> => { throw new Error('The seed command keeps no files and sends no mail') }
  const deps: Deps = { ...database, config, now: Date.now, log: () => undefined, publish: () => undefined, disconnect: () => undefined, mail: { send: nothing }, files: { uploadTo: nothing, read: nothing, write: nothing, remove: nothing, showAt: nothing } }
  try {
    if (what === 'reference') await seedReference(deps, deps.now())
    else if (what === 'demo') {
      const refusal = demoRefusal(deps)
      if (refusal) throw new Error(refusal)
      await seedDemo(deps, deps.now())
    } else await createFirstAdmin(deps, { staffNo: values['staff-no'] ?? '', name: values.name ?? '', email: values.email ?? '' })
    console.log(`Done: ${what}, in the database "${config.MONGODB_DB}".`)
  } finally {
    await database.close()
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
