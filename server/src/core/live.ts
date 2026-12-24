import type { Server as HttpServer } from 'node:http'
import { Router } from 'express'
import { Server } from 'socket.io'
import { hashOf, newToken } from './crypto'
import { room, type Deps } from './deps'
import { may, who, whoIs, type Who } from './who'

const TICKET = 60_000

/** The socket goes straight to this server, where the site's cookie does not reach. So the site asks for a ticket first: good once, for a minute. */
export const ticketRoutes = (deps: Deps) =>
  Router().post('/live/ticket', async (_req, res) => {
    const ticket = newToken()
    await deps.on('tickets').insertOne({ _id: hashOf(deps.config.APP_SECRET, 'ticket', ticket), sessionId: who(res).sessionId ?? null, expiresAt: new Date(deps.now() + TICKET) })
    res.json({ ticket })
  })

const roomsOf = (person: Who): string[] => {
  if (person.kind === 'guest') return [room.everyone]
  if (person.kind === 'citizen') return [room.everyone, room.citizen(person.citizenId)]
  return [room.everyone, room.staff(person.staffId), ...(person.departmentId ? [room.department(person.departmentId)] : []), ...(may(person, 'moderation.review') ? [room.moderators] : [])]
}

export function openLive(server: HttpServer, deps: Deps): Pick<Deps, 'publish' | 'disconnect'> & { close: () => Promise<void> } {
  const io = new Server(server, { path: '/live', cors: { origin: deps.config.SITE_ORIGINS }, serveClient: false, maxHttpBufferSize: 10_000 })
  io.use(async (socket, next) => {
    try {
      const said = String(socket.handshake.auth.ticket ?? '')
      const ticket = await deps.on('tickets').findOneAndDelete({ _id: hashOf(deps.config.APP_SECRET, 'ticket', said) })
      if (!ticket || ticket.expiresAt.getTime() <= deps.now()) return next(new Error('ticket'))
      await socket.join(roomsOf(ticket.sessionId ? await whoIs(deps, ticket.sessionId) : { kind: 'guest' }))
      next()
    } catch {
      next(new Error('ticket'))
    }
  })
  io.on('connection', (socket) => {
    // Comments only go to people who have that report open. What is held back is told to its author and staff in other rooms.
    socket.on('watch', async (id: unknown) => {
      if (typeof id !== 'string' || id.length > 40 || socket.rooms.size > 20) return
      if (await deps.on('reports').countDocuments({ _id: id, visibility: 'public' }, { limit: 1 })) await socket.join(room.report(id))
    })
    socket.on('leave', (id: unknown) => { if (typeof id === 'string') void socket.leave(room.report(id)) })
  })
  return {
    publish: (to, event) => void io.to(to).emit('event', event),
    disconnect: (to) => io.in(to).disconnectSockets(true),
    close: () => io.close(),
  }
}
