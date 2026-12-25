import type { Admin } from '@/domain/platform'
import type { CityToday } from '@/domain/showcase'
import type { Official } from '@/domain/operations'
import type { AppNotification, Category, Citizen, Comment, Department, Engagement, Report } from '@/domain/types'
import type { CitySnapshot, CityDataSource } from '../source'
import { http, ServerRefusal } from './http'

/** B3. What anyone may read, answered by the server. */

interface Directory {
  areas: string[]
  categories: Category[]
  departments: Department[]
  officials: Official[]
  admins: Admin[]
}
interface Page {
  reports: Report[]
  people: Citizen[]
  comments: Comment[]
  next: string | null
}
/** The signed-in citizen's own side of the community. */
interface Mine {
  citizen: Citizen | null
  engagement: Engagement
  notifications: AppNotification[]
}

/** As many reports as a browser starts with, newest first. */
const MOST = 200

let asking: Promise<Directory> | null = null
/** The five lists are wanted together, so one answer serves all of them. It is not kept: signing in changes it. */
const directory = () => (asking ??= http.get<Directory>('/directory').finally(() => { asking = null }))

async function pages(filter: string): Promise<Page[]> {
  const got: Page[] = []
  let cursor: string | null = null
  do {
    const page: Page = await http.get<Page>(`/reports?limit=100${filter}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)
    got.push(page)
    cursor = page.next
  } while (cursor && got.length * 100 < MOST)
  return got
}

/** Nobody is signed in, or a member of staff is: neither has a side of their own. */
const mySide = () => http.get<Mine | null>('/me/community').catch((error: unknown) => {
  if (error instanceof ServerRefusal && (error.status === 401 || error.status === 403)) return null
  throw error
})

const once = <T extends { id: string }>(items: T[]) => [...new Map(items.map((i) => [i.id, i])).values()]

export const reading: Partial<CityDataSource> = {
  listAreas: async () => (await directory()).areas,
  listCategories: async () => (await directory()).categories,
  listDepartments: async () => (await directory()).departments,
  listOfficials: async () => (await directory()).officials,
  listAdmins: async () => (await directory()).admins,

  loadCommunity: async () => {
    const side = mySide()
    // One's own reports come too, however old they are, and also those that wait for a moderator.
    // And whatever waits at a desk, however old. The server answers a visitor with nothing.
    const [newest, own, mine] = await Promise.all([pages(''), side.then(async (m) => (m?.citizen ? pages('&author=me') : [await http.get<Page>('/me/work')])), side])
    const all = [...newest, ...own]
    const me = mine?.citizen ?? null
    return {
      // Last wins, so the full record of the person signed in replaces the public one.
      citizens: once([...all.flatMap((p) => p.people), ...(me ? [me] : [])]),
      reports: once(all.flatMap((p) => p.reports)).sort((a, b) => b.createdAt - a.createdAt),
      comments: once(all.flatMap((p) => p.comments)),
      engagement: me ? { [me.id]: mine!.engagement } : {},
      notifications: me ? mine!.notifications : [],
    }
  },

  loadToday: () => http.get<CityToday>('/public/today'),
  loadCity: () => http.get<CitySnapshot>('/city'),
}
