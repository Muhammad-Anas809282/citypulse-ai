/**
 * Turns an OpenStreetMap extract into the compact road network the route planner uses.
 *
 *   node scripts/build-roads.mjs karachi.json
 *
 * The extract comes from any Overpass server:
 *   [out:json][timeout:90];
 *   way["highway"~"^(motorway|trunk|primary|secondary|tertiary)(_link)?$"](24.775,66.945,25.035,67.275);
 *   out body; >; out skel qt;
 */
import { readFileSync, writeFileSync } from 'node:fs'

const CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'link']
/** Points closer than this to the straight line between their neighbours are dropped, in metres. */
const TOLERANCE = 14

const { elements } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const at = new Map(elements.filter((e) => e.type === 'node').map((n) => [n.id, [n.lat, n.lon]]))
const ways = elements.filter((e) => e.type === 'way' && e.nodes.every((n) => at.has(n)) && !['no', 'private'].includes(e.tags.access))

const rad = (d) => (d * Math.PI) / 180
const metres = ([a, b], [c, d]) => Math.hypot((c - a) * 111_195, (d - b) * 111_195 * Math.cos(rad(24.9)))

/** Mappers spell one road several ways. One spelling each, so directions do not announce the same road twice. */
const spelling = [
  [/^\([^)]*\)/, ''], [/\s*\([^)]*\)/g, ''], [/\bRd\b\.?/g, 'Road'], [/\bRaod\b/g, 'Road'], [/\bFly Over\b/g, 'Flyover'],
  [/([a-z])[- ][eE][- ](?=[A-Z])/g, '$1-e-'], [/^(Khayban|Khayaba)-e-/, 'Khayaban-e-'], [/^Khayaban-e-Sher Shah Suri$/, 'Shahrah-e-Sher Shah Suri'],
  [/^Shahrah-e-Faisal.*/, 'Shahrah-e-Faisal'], [/^New M\.? ?A\.? ?Jinnah Road$/, 'New M.A. Jinnah Road'], [/^Shaheed-e-Millat$/, 'Shaheed-e-Millat Road'], [/^Gulistan e jauhar/i, 'Gulistan-e-Jauhar'], [/\s+/g, ' '],
]
/** Signs on ramps name where the ramp goes, not the ramp. */
const RAMP = /^(exit|off ramp|on ramp|flyover exit)\b|\bramp\b/i
/** Latin letters only. A street known only in Urdu script has no name here, and is described by its class. */
const nameOf = (t) => {
  const name = [t['name:en'], t.name, t['alt_name:en'], t.int_name].find((n) => n && /^[\x20-\x7e’]+$/.test(n))
  return !name || RAMP.test(name) ? '' : spelling.reduce((n, [from, to]) => n.replace(from, to), name).trim()
}

/* One directed piece per pair of neighbouring nodes. */
const pieces = new Map()
const link = (from, to, info) => {
  if (from === to) return
  if (!pieces.has(from)) pieces.set(from, [])
  pieces.get(from).push({ to, ...info })
}
for (const w of ways) {
  const t = w.tags
  const kind = t.highway.endsWith('_link') ? 'link' : t.highway
  const oneway = t.oneway === 'yes' || t.oneway === '1' || t.junction === 'roundabout' || (t.highway === 'motorway' && t.oneway !== 'no')
  const info = { cls: CLASSES.indexOf(kind), name: nameOf(t), high: t.bridge === 'yes' || t.bridge === 'viaduct', noBikes: t.motorcycle === 'no' || t.highway.startsWith('motorway'), oneway }
  w.nodes.forEach((n, i) => {
    if (!i) return
    const before = w.nodes[i - 1]
    if (t.oneway !== '-1') link(before, n, info)
    if (!oneway || t.oneway === '-1') link(n, before, info)
  })
}

/* Keep only the part where every place can reach every other place. */
const reach = (start, next) => {
  const seen = new Set([start])
  const stack = [start]
  while (stack.length) for (const n of next(stack.pop())) if (!seen.has(n)) { seen.add(n); stack.push(n) }
  return seen
}
const back = new Map()
for (const [from, list] of pieces) for (const p of list) (back.get(p.to) ?? back.set(p.to, []).get(p.to)).push(from)
const hub = [...pieces.keys()].reduce((best, n) => { const d = metres(at.get(n), [24.9176, 67.0969]); return d < best.d ? { n, d } : best }, { d: Infinity }).n
const out = reach(hub, (n) => (pieces.get(n) ?? []).map((p) => p.to))
const into = reach(hub, (n) => back.get(n) ?? [])
const kept = new Set([...out].filter((n) => into.has(n)))
for (const [from, list] of pieces) kept.has(from) ? pieces.set(from, list.filter((p) => kept.has(p.to))) : pieces.delete(from)

/* A node matters where roads meet or change. Everything between two of those becomes one edge. */
const neighbours = new Map([...kept].map((n) => [n, new Set()]))
for (const [from, list] of pieces) for (const p of list) { neighbours.get(from).add(p.to); neighbours.get(p.to).add(from) }
const sameRoad = (a, b) => a.cls === b.cls && a.name === b.name && a.high === b.high && a.noBikes === b.noBikes && a.oneway === b.oneway
const infosAt = new Map([...kept].map((n) => [n, []]))
for (const [from, list] of pieces) for (const p of list) { infosAt.get(from).push(p); infosAt.get(p.to).push(p) }
const junction = (n) => { const infos = infosAt.get(n); return neighbours.get(n).size !== 2 || !infos.every((i) => sameRoad(i, infos[0])) }

const simplify = (line) => {
  if (line.length < 3) return line
  const [a, b] = [line[0], line.at(-1)]
  const k = Math.cos(rad(24.9))
  const [bx, by] = [(b[1] - a[1]) * k * 111_195, (b[0] - a[0]) * 111_195]
  let far = 0
  let index = 0
  line.forEach((p, i) => {
    const [x, y] = [(p[1] - a[1]) * k * 111_195, (p[0] - a[0]) * 111_195]
    const t = Math.min(1, Math.max(0, (x * bx + y * by) / (bx * bx + by * by || 1)))
    const d = Math.hypot(x - t * bx, y - t * by)
    if (d > far) { far = d; index = i }
  })
  return far <= TOLERANCE ? [a, b] : [...simplify(line.slice(0, index + 1)).slice(0, -1), ...simplify(line.slice(index))]
}

const edges = []
for (const start of kept) {
  if (!junction(start)) continue
  for (const first of pieces.get(start) ?? []) {
    const line = [start, first.to]
    while (!junction(line.at(-1)) && line.at(-1) !== start) {
      const next = pieces.get(line.at(-1)).find((p) => p.to !== line.at(-2))
      if (!next) break
      line.push(next.to)
    }
    edges.push({ from: start, to: line.at(-1), info: first, line })
  }
}
/* A two-way street is stored once and used in both directions. */
const unique = new Map()
for (const e of edges) {
  const key = e.line.join()
  const twin = unique.get([...e.line].reverse().join())
  if (twin && !e.info.oneway) twin.both = true
  else if (!unique.has(key)) unique.set(key, e)
}
const list = [...unique.values()].filter((e) => e.from !== e.to)

/* Google's polyline format: small signed steps, five bits to a character. */
const number = (value) => {
  let v = value < 0 ? ~(value << 1) : value << 1
  let text = ''
  while (v >= 32) { text += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5 }
  return text + String.fromCharCode(v + 63)
}
const encoder = () => { let last = [0, 0]; return (p) => { const now = [Math.round(p[0] * 1e5), Math.round(p[1] * 1e5)]; const text = number(now[0] - last[0]) + number(now[1] - last[1]); last = now; return text } }

const ids = [...new Set(list.flatMap((e) => [e.from, e.to]))].sort((a, b) => at.get(a)[0] - at.get(b)[0] || at.get(a)[1] - at.get(b)[1])
const index = new Map(ids.map((n, i) => [n, i]))
const names = [...new Set(list.map((e) => e.info.name))].sort()
const point = encoder()
const nodes = ids.map((n) => point(at.get(n))).join('')
/* from, to, class and flags, name, number of middle points, then the points as steps from the start. */
const roads = list.map((e) => {
  const middle = simplify(e.line.map((n) => at.get(n))).slice(1, -1)
  const flags = e.info.cls | (e.both ? 8 : 0) | (e.info.high ? 16 : 0) | (e.info.noBikes ? 32 : 0)
  const step = encoder()
  step(at.get(e.from))
  return [index.get(e.from), index.get(e.to) - index.get(e.from), flags, names.indexOf(e.info.name), middle.length].map(number).join('') + middle.map(step).join('')
}).join('')

const text = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
writeFileSync(process.argv[3] ?? 'src/data/geo/roads.ts', `/**
 * Karachi's main roads from OpenStreetMap contributors (ODbL), packed by scripts/build-roads.mjs.
 * Read it with \`openRoads\` in src/data/routing/network.ts. Do not edit by hand.
 */
export const roadNames = ${text(names.join('|'))}
export const roadNodes = ${text(nodes)}
export const roadEdges = ${text(roads)}
`)
const km = (cls) => Math.round(list.filter((e) => e.info.cls === cls).reduce((s, e) => s + e.line.slice(1).reduce((m, n, i) => m + metres(at.get(e.line[i]), at.get(n)), 0), 0) / 1000)
console.log({ ways: ways.length, kept: kept.size, nodes: ids.length, edges: list.length, names: names.length, kB: Math.round((nodes.length + roads.length + names.join('|').length) / 1024), km: Object.fromEntries(CLASSES.map((c, i) => [c, km(i)])) })
