import { z } from 'zod'

const optional = z.string().trim().min(1).optional()
const Settings = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(8080),
  MONGODB_URI: z.string().min(1),
  MONGODB_DB: z.string().regex(/^[\w-]+$/).default('citypulse'),
  /** Where the website is, exactly as the browser says it: https://example.com. Several are separated by commas. */
  SITE_ORIGINS: z.string().default('http://localhost:5180').transform((s) => s.split(',').map((o) => o.trim()).filter(Boolean)),
  /** Signs sessions, codes and hashes. At least 32 characters. */
  APP_SECRET: z.string().min(32),
  /** Seals the audit log. Never the same as APP_SECRET. */
  AUDIT_SECRET: z.string().min(32),
  /** Proves that a request came through our own site, so its visitor address can be believed. */
  PROXY_SECRET: optional,
  /** `screen` returns the code in the answer. Only for development and tests. */
  CODES: z.enum(['screen', 'email']).default('email'),
  RESEND_API_KEY: optional,
  MAIL_FROM: optional,
  R2_ENDPOINT: optional,
  R2_BUCKET: optional,
  R2_ACCESS_KEY_ID: optional,
  R2_SECRET_ACCESS_KEY: optional,
  /** Where files go when there is no R2. Development only. */
  FILES_DIR: z.string().default('.files'),
  /** A name of our own on purpose: many computers have a GEMINI_API_KEY for something else, and that one is never ours to spend. */
  CITYPULSE_GEMINI_KEY: optional,
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  /** Dollars a day. After that, the rules answer until midnight in Karachi. */
  AI_DAILY_BUDGET: z.coerce.number().min(0).default(1),
  /** Google may learn from what the unpaid tier is sent, so real people's words may only go to a paid one. */
  GEMINI_PAID: z.stringbool().default(false),
  VAPID_PUBLIC_KEY: optional,
  VAPID_PRIVATE_KEY: optional,
  VAPID_SUBJECT: optional,
})
export type Config = z.output<typeof Settings>

/** Reads and checks every setting before anything starts. The message names what is wrong, never its value. */
export function readConfig(env: Record<string, string | undefined>): Config {
  const read = Settings.safeParse(env)
  if (!read.success) throw new Error(`These settings are missing or wrong: ${[...new Set(read.error.issues.map((i) => i.path.join('.')))].join(', ')}`)
  const c = read.data
  if (c.APP_SECRET === c.AUDIT_SECRET) throw new Error('APP_SECRET and AUDIT_SECRET must not be the same')
  if (c.NODE_ENV === 'production') {
    if (c.CODES === 'screen') throw new Error('CODES=screen would let anyone sign in as anyone. It is refused in production')
    const missing = (['PROXY_SECRET', 'RESEND_API_KEY', 'MAIL_FROM', 'R2_ENDPOINT', 'R2_BUCKET', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'] as const).filter((k) => !c[k])
    if (missing.length) throw new Error(`Production also needs: ${missing.join(', ')}`)
  }
  return c
}
