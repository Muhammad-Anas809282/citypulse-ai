import { MongoMemoryReplSet } from 'mongodb-memory-server'

/** One small MongoDB for development and tests, shared by everyone on this computer. Its data is gone when it stops. */
const port = Number(process.env.DB_PORT ?? 27117)
const set = await MongoMemoryReplSet.create({
  binary: { version: process.env.MONGOMS_VERSION ?? '8.2.6' },
  replSet: { name: 'rs0', count: 1, storageEngine: 'wiredTiger', args: ['--wiredTigerCacheSizeGB', '0.25'] },
  instanceOpts: [{ port }],
})
console.log(`MongoDB is ready at mongodb://127.0.0.1:${port}/?replicaSet=rs0`)
const stop = async () => { await set.stop(); process.exit(0) }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
setInterval(() => undefined, 60_000)
