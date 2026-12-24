import { randomUUID } from 'node:crypto'
import express, { Router, type Request, type Response } from 'express'
import { z } from 'zod'
import type { Deps } from '../core/deps'
import { Refusal, refuse } from '../core/errors'
import { onceOnly, read } from '../core/http'
import { spend } from '../core/limits'
import { visibleTo } from '../core/views'
import { needActive, needOfficial, who } from '../core/who'
import { isFolder } from './files'
import { keysOf, photoKey, rawKey, type Upload } from './media/keys'
import { redraw } from './media/redraw'

const MOST_MB = 15
const MOST_BYTES = MOST_MB * 1_048_576
const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const Ask = z.strictObject({ type: z.string().max(100), bytes: z.int().positive() })
const Size = z.strictObject({ size: z.enum(['small', 'large']).default('large') })
const Nothing = z.strictObject({})

/** Who may add a photo: a citizen who may take part, or an official with proof to show. */
async function uploader(deps: Deps, res: Response): Promise<{ id: string; kind: 'citizen' | 'staff' }> {
  if (who(res).kind === 'staff') return { id: needOfficial(res, 'evidence.upload').staffId, kind: 'staff' }
  return { id: (await needActive(deps, res))._id, kind: 'citizen' }
}

/** Only an id the server could have made. Anything else, such as a path, is not looked for at all. */
function idIn(req: Request): string {
  const id = z.uuid().safeParse(req.params.id)
  if (!id.success) throw refuse.missing('This photo')
  return id.data
}

const summary = ({ _id, width, height }: Upload) => ({ id: _id, width, height })

/** Photos: permission to upload, checking, redrawing, showing. */
export function mediaRoutes(deps: Deps) {
  // Opening a large picture takes a lot of memory, so a small server does one at a time.
  let queue: Promise<unknown> = Promise.resolve()
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const next = queue.then(work)
    queue = next.catch(() => undefined)
    return next
  }

  /** Reads back what arrived, checks it and redraws it. Run in turn, so a second call finds it done. */
  async function finish(mine: { _id: string; ownerId: string; ownerKind: 'citizen' | 'staff' }): Promise<Upload> {
    const media = deps.on('media')
    const id = mine._id
    const row = await media.findOne(mine)
    if (!row) throw refuse.missing('This photo')
    if (row.state === 'ready') return row
    if (row.state === 'refused') throw refuse.invalid('That photo could not be used. Add another one.')
    const body = await deps.files.read(rawKey(id))
    if (!body) throw refuse.conflict('The photo has not arrived yet. Send it again.')
    let made: Awaited<ReturnType<typeof redraw>>
    try {
      if (body.length > MOST_BYTES) throw refuse.invalid(`That photo is over ${MOST_MB} MB. Choose a smaller one.`)
      made = await redraw(body)
    } catch (error) {
      if (error instanceof Refusal) {
        await media.updateOne({ ...mine, state: 'pending' }, { $set: { state: 'refused' } })
        await deps.files.remove([rawKey(id)])
      }
      throw error
    }
    await deps.files.write(photoKey(id, 'large'), made.large, 'image/jpeg')
    await deps.files.write(photoKey(id, 'small'), made.small, 'image/jpeg')
    const done = await media.findOneAndUpdate({ ...mine, state: 'pending' }, { $set: { state: 'ready', width: made.width, height: made.height, bytes: made.large.length } }, { returnDocument: 'after' })
    if (!done) {
      // A second server may have finished it first. Otherwise it was removed while it was being redrawn, so what was just written goes too.
      const now = await media.findOne(mine)
      if (now?.state === 'ready') return now
      await deps.files.remove(keysOf(id))
      throw refuse.conflict('That photo was removed.')
    }
    await deps.files.remove([rawKey(id)])
    return done
  }

  return Router()
    .post('/media', async (req, res) => {
      const owner = await uploader(deps, res)
      await onceOnly(deps)(req, res, async () => {
        const { type, bytes } = read(Ask, req.body)
        if (type.startsWith('video/')) throw refuse.invalid('Videos cannot be added yet. Add a photo instead.')
        if (!TYPES.includes(type)) throw refuse.invalid('Use a JPG, PNG or WebP photo.')
        if (bytes > MOST_BYTES) throw refuse.invalid(`That photo is over ${MOST_MB} MB. Choose a smaller one.`)
        await spend(deps, 'uploads', owner.id)
        // No `expiresAt`: `sweepMedia` forgets the files and the row together.
        const row: Upload = { _id: randomUUID(), ownerId: owner.id, ownerKind: owner.kind, kind: 'image', state: 'pending', bytes, reportId: null, at: deps.now(), raw: true }
        await deps.on('media').insertOne(row)
        return { status: 201, body: { id: row._id, upload: await deps.files.uploadTo(rawKey(row._id), bytes, type) } }
      })
    })
    // Development only: the folder store has no address of its own to upload to. The signed address is the permission.
    .put(
      '/media/upload',
      (req, res, next) => {
        if (!isFolder(deps.files)) throw refuse.missing('This address')
        const slot = typeof req.query.token === 'string' ? deps.files.admit(req.query.token) : null
        if (!slot) throw refuse.forbidden('That upload address is no longer good. Add the photo again.')
        res.locals.slot = slot
        next()
      },
      express.raw({ type: TYPES, limit: MOST_BYTES }),
      async (req, res) => {
        const { key, bytes, type } = res.locals.slot
        if (!Buffer.isBuffer(req.body) || req.get('content-type') !== type || req.body.length !== bytes) throw refuse.invalid('The photo did not arrive whole. Add it again.')
        await deps.files.write(key, req.body, type)
        res.status(204).end()
      },
    )
    .post('/media/:id/finish', async (req, res) => {
      const owner = await uploader(deps, res)
      read(Nothing, req.body)
      const mine = { _id: idIn(req), ownerId: owner.id, ownerKind: owner.kind }
      res.json(summary(await inTurn(() => finish(mine))))
    })
    .delete('/media/:id', async (req, res) => {
      const owner = await uploader(deps, res)
      const id = idIn(req)
      const mine = { _id: id, ownerId: owner.id, ownerKind: owner.kind }
      // The row stays until the sweep, so nothing that still arrives for it is ever left over.
      const { matchedCount } = await deps.on('media').updateOne({ ...mine, reportId: null }, { $set: { state: 'refused' } })
      if (!matchedCount) {
        if (await deps.on('media').countDocuments(mine)) throw refuse.conflict('This photo is part of a report, so it stays.')
        throw refuse.missing('This photo')
      }
      await deps.files.remove(keysOf(id))
      res.status(204).end()
    })
    .get('/media/:id/file', async (req, res) => {
      const id = idIn(req)
      const { size } = read(Size, req.query)
      const viewer = who(res)
      const row = await deps.on('media').findOne({ _id: id, state: 'ready' })
      const own = (viewer.kind === 'citizen' && row?.ownerKind === 'citizen' && row.ownerId === viewer.citizenId) || (viewer.kind === 'staff' && row?.ownerKind === 'staff' && row.ownerId === viewer.staffId)
      // A photo of a report is seen by whoever may see the report. One that is not in a report, by its owner only.
      const report = row?.reportId ? await deps.on('reports').findOne({ _id: row.reportId, ...visibleTo(viewer) }, { projection: { visibility: 1 } }) : null
      // The same answer for "not yours" and "not there", so nothing can be learned by trying.
      if (!row || (!own && !report)) throw refuse.missing('This photo')
      // What everyone may see can be kept a little while, but for less than the address it leads to lasts.
      if (report?.visibility === 'public') res.set('Cache-Control', 'private, max-age=240')
      const key = photoKey(id, size)
      if (!isFolder(deps.files)) return res.redirect(await deps.files.showAt(key))
      const body = await deps.files.read(key)
      if (!body) throw refuse.missing('This photo')
      res.type('image/jpeg').send(body)
    })
}
