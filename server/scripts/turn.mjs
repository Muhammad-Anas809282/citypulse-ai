import { spawn } from 'node:child_process'
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Runs a heavy command when it is its turn: `node server/scripts/turn.mjs npx vitest run`.
 * Several people work on this small computer at once, and two test runs together are slower than one after the other.
 */
const lock = join(tmpdir(), 'citypulse-turn')
const old = 6 * 60_000
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
for (;;) {
  try {
    mkdirSync(lock)
    break
  } catch {
    try {
      if (Date.now() - statSync(lock).mtimeMs > old) rmSync(lock, { recursive: true, force: true })
    } catch { /* It was just given back. */ }
    await wait(700)
  }
}
writeFileSync(join(lock, 'who'), process.argv.slice(2).join(' '))
const back = () => rmSync(lock, { recursive: true, force: true })
const [command, ...args] = process.argv.slice(2)
const run = spawn([command, ...args.map((a) => (/\s/.test(a) ? `"${a}"` : a))].join(' '), { stdio: 'inherit', shell: true })
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { run.kill(); back(); process.exit(1) })
run.on('exit', (code) => { back(); process.exit(code ?? 1) })
