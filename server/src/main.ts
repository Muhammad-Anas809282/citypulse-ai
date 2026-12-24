import { createServer } from 'node:http'
import { createApp } from './app'
import { readConfig } from './core/config'
import { connect } from './core/db'
import type { Deps } from './core/deps'
import { makeIndexes } from './core/indexes'
import { openLive } from './core/live'
import { createFiles } from './modules/files'
import { startJobs } from './modules/jobs'
import { createMail } from './modules/mailer'

const config = readConfig(process.env)
const log: Deps['log'] = (line) => console.log(JSON.stringify({ at: new Date().toISOString(), ...line }))
const database = await connect(config.MONGODB_URI, config.MONGODB_DB)
await makeIndexes(database)

const deps: Deps = { ...database, config, now: Date.now, log, mail: createMail(config), files: createFiles(config), publish: () => undefined, disconnect: () => undefined }
const server = createServer(createApp(deps))
const live = openLive(server, deps)
Object.assign(deps, { publish: live.publish, disconnect: live.disconnect })
const stopJobs = startJobs(deps)
server.listen(config.PORT, () => log({ level: 'info', message: `Listening on ${config.PORT}` }))

let stopping = false
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    if (stopping) return
    stopping = true
    stopJobs()
    await live.close()
    await database.close()
    process.exit(0)
  })
}
