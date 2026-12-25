# CityPulse server

Express, MongoDB and Socket.IO in one Node service. It reads the website's rules and seed files from
`../src/domain` and `../src/data`, so it is always run from a full copy of the repository.

## On your own computer

Node 22.24 or newer. All commands run from the repository's folder.

```
npm --prefix server ci
npm --prefix server run db          # a small MongoDB on port 27117. Leave it running. Its data is gone when it stops.
```

Copy `server/.env.example` to `server/.env` and set at least:

```
MONGODB_URI=mongodb://127.0.0.1:27117/?replicaSet=rs0
MONGODB_DB=citypulse_dev
APP_SECRET=<32 or more random characters>
AUDIT_SECRET=<32 or more, different>
CODES=screen
```

A random value: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.

Then, in a second window:

```
npm --prefix server run seed -- demo
cd server
npx tsx --env-file=.env watch src/main.ts
```

`http://localhost:8080/healthz` answers `{"ok":true}` when the server can reach its database.
`npm --prefix server run dev` and `start` do not read `.env`. They use the settings already in the environment.

## Tests

The database above must be running.

```
npm --prefix server ci && npm ci     # some tests also load parts of the website
npm --prefix server run typecheck
npm --prefix server test
```

Each test file gets a database of its own and drops it. When several people work on one computer, put
`node server/scripts/turn.mjs` in front so that runs take turns. `MONGOMS_VERSION` picks the MongoDB
version that `run db` starts (default 8.2.6), and `DB_PORT` the port.

## Seeding

| Command (`npm --prefix server run seed -- ...`) | What it does | Where it may run |
| --- | --- | --- |
| `reference` | Adds departments, categories, areas, districts, zones, rules and settings that are missing. Changes nothing that exists | Any database |
| `demo` | **Empties the database**, then loads the website's invented city | Only if `NODE_ENV` is not `production` and the name contains `dev`, `staging` or `test` |
| `admin --staff-no CP-0001 --name "Full Name" --email you@your.domain` | Creates the first administrator, with every administrator power, and writes it in the audit log. Refused if any administrator exists | A real database |

The demo city has no email identities, so nobody can sign in as one of its invented citizens by email.
Its staff addresses end in `.example`, which cannot receive mail. Drawn demo photos stay inside their reports.
Emptying the database does not delete files already uploaded to R2.

## Setting up staging

These are the owner's steps: each needs an account. None of them has been done or tried.

1. **Region.** The plan puts everything in Singapore. Before creating anything, check in the Atlas screens that the
   plan you want (Free or Flex) is offered in Singapore (AWS `ap-southeast-1`). This was not confirmed, and
   Render cannot move a service later.
2. **MongoDB Atlas.** Create a cluster and a database user with read and write on one database only. Copy the
   connection string: that is `MONGODB_URI`. Under Network Access, allow your own address and the outbound
   addresses that Render shows for the service.
3. **Cloudflare R2.** Create a private bucket (`R2_BUCKET`) and an API token limited to it
   (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`). `R2_ENDPOINT` is `https://<account id>.r2.cloudflarestorage.com`.
   The browser uploads straight to the bucket, so add a CORS rule that allows `PUT` from the website's address.
4. **Email.** Create a Resend account, verify your domain, and take `RESEND_API_KEY`. `MAIL_FROM` is an address
   on that domain.
5. **Secrets.** Make `APP_SECRET`, `AUDIT_SECRET` and `PROXY_SECRET` (three different values) and keep them in a
   password manager. A changed `AUDIT_SECRET` makes the old audit log look altered.
6. **Render.** New, Blueprint, choose this repository. It reads `render.yaml` and asks for each value marked
   `sync: false`. `SITE_ORIGINS` is the live website's address, such as `https://your-live-site.vercel.app`.
   `CITYPULSE_GEMINI_KEY` and the three `VAPID_` values may be left for later, and set `GEMINI_PAID=true` in the
   dashboard only for a paid key. The database is `citypulse_staging` (`MONGODB_DB`).
7. **Fill it**, from your own computer, with the same database, `APP_SECRET` and `AUDIT_SECRET` as staging
   (PowerShell):

   ```
   $env:MONGODB_URI='...'; $env:MONGODB_DB='citypulse_staging'; $env:APP_SECRET='...'; $env:AUDIT_SECRET='...'
   npm --prefix server run seed -- demo
   ```

   For a real database use `reference` and then `admin` in place of `demo`.
8. Open `https://<service>.onrender.com/healthz`. The free plan sleeps after 15 minutes without requests, takes
   about a minute to wake, and runs no scheduled job while asleep.

`render.yaml` deploys only after the checks in `.github/workflows/test.yml` pass.

## The website on Vercel

The plan uses a second Vercel project for the live build, with `VITE_DATA_MODE=live`. The browser calls `/api/...`
on the site's own address, so the sign-in cookie belongs to the site. In `vercel.json` the rule for `/api` must
come before the catch-all:

```json
"rewrites": [
  { "source": "/api/(.*)", "destination": "https://<service>.onrender.com/api/$1" },
  { "source": "/((?!assets/).*)", "destination": "/index.html" }
]
```

Both Vercel projects build the same `vercel.json`. The demo never calls `/api`, so the rule does it no harm.
Live connections go to Render directly, not through Vercel.

### Sending `x-proxy-secret`

The server believes the visitor's address (`X-Forwarded-For`) only when the request carries `x-proxy-secret`
equal to `PROXY_SECRET`. Without it, every visitor looks like the proxy, so limits counted per network are shared
by the whole site.

A plain `rewrites` entry cannot add a request header. Vercel's
[`vercel.json` reference](https://vercel.com/docs/project-configuration/vercel-json) describes `transforms` on
`routes` entries, which can set a request header from an environment variable. It **does not say** whether that
header reaches an external destination. This may therefore work, and has to be tried on staging:

```json
"routes": [
  {
    "src": "/api/(.*)",
    "dest": "https://<service>.onrender.com/api/$1",
    "transforms": [
      { "type": "request.headers", "op": "set", "target": { "key": "x-proxy-secret" }, "args": "$PROXY_SECRET", "env": ["PROXY_SECRET"] }
    ]
  }
]
```

It replaces the `/api` rewrite. Set `PROXY_SECRET` in the Vercel project to the same value as on Render. If a
variable is not set, Vercel sends the text `$PROXY_SECRET` itself. To check it, send more sign-in code requests
than one network may (10 an hour) from two different networks: the second network must not be refused because of
the first. If the header does not arrive, the alternative is a small Vercel middleware or function that adds it,
which has not been built.

## Not verified

- Nothing has been deployed: not Render, Vercel, Atlas, R2 or email.
- `render.yaml` follows Render's Blueprint reference but has not been loaded by Render.
- The GitHub workflow has not run.
- The server was started locally with `npm --prefix server start` against the local database, with the website's
  packages also installed. A start with only `server/` installed, as on Render, has not been tried.
