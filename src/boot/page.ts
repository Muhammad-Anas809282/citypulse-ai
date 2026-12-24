import { readFileSync } from 'node:fs'
import { markBox, markPaths, onDark } from '../components/brand/mark.ts'
import { wordmark } from './wordmark.ts'

/*
 * Puts the loading screen together when the project is built or served. vite.config.ts writes it into index.html, so
 * the first answer from the server already shows it. It uses the drawing, the rhythm and the colours of the app itself.
 */
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

/** Karachi from left to right: houses, Mazar-e-Quaid, Merewether Tower, the heartbeat, Teen Talwar, Habib Bank Plaza, Bahria Icon Tower, a mosque. The line goes on past both ends. */
export const skyline =
  'M-3000 170H60V146H92V130H124V152H152V170H196L210 122H220C222 92 246 72 270 69V58V69C294 72 318 92 320 122H330L344 170H396V148H424V136H462V156H492V170H532V104H528L544 66L560 104H556V170H604V152H640V170' +
  'H738L753 156L766 170H780L804 28L830 204L847 170H884' +
  'H922L929 84L936 170H944L952 58L960 170H968L975 84L982 170H1034V138H1066V170H1092V52H1099V43H1141V52H1148V170H1186V124H1214V108H1240V138H1262V170H1296V72H1309V30L1318 10L1327 30V170H1364V148H1394V170H1430C1430 138 1452 126 1474 124C1496 126 1518 138 1518 170H1534V88L1540 72L1546 88V170H4600'

/** Two sets of streets on the 48 px grid, with a light at each end. They stay clear of the words in the middle. */
const roads = [
  ['M48 144H192V288H288', 'M912 96H768V240', 'M144 480H240V384', 'M336 528H432V576'],
  ['M0 336H144V240', 'M960 336H816V432H672', 'M528 48V96H624', 'M240 48V96H336'],
]
const ends = (path: string) => {
  let [x, y] = path.match(/^M(\d+) (\d+)/)!.slice(1).map(Number) as [number, number]
  const first = [x, y]
  for (const [, way, to] of path.matchAll(/([HV])(\d+)/g)) way === 'H' ? (x = Number(to)) : (y = Number(to))
  return [first, [x, y]] as [number, number][]
}

const svg = (box: string, inside: string, attributes = '') => `<svg viewBox="${box}" fill="none" ${attributes}>${inside}</svg>`
const round = 'stroke-linecap="round" stroke-linejoin="round"'

const mark = `<span class="living" style="--living-dot:${onDark.dot}"><span class="living-body">
<span class="living-glow">${svg(markBox, `<g style="filter:blur(3.4px)" ${round}><path d="${markPaths.ring}" stroke="var(--electric-deep)" stroke-width="7"/><path d="${markPaths.pulse}" stroke="var(--electric)" stroke-width="8"/></g>`)}</span>
${svg(markBox, `<g stroke-width="4" ${round}><path d="${markPaths.ring}" stroke="#fff"/><path d="${markPaths.pulse}" stroke="${onDark.pulse}"/></g><circle cx="${markPaths.dot.cx}" cy="${markPaths.dot.cy}" r="${markPaths.dot.r}" fill="${onDark.dot}"/>`)}
<span class="living-run"><span>${svg(markBox, `<path d="${markPaths.pulse}" stroke="var(--flash)" stroke-width="4" ${round}/>`)}</span></span>
<span class="living-signal"></span></span></span>`

export const markup = `<div id="boot">
<div class="boot-back" aria-hidden="true"><div class="boot-grid"></div>${roads.map((set) => svg('0 0 960 624', set.map((d) => `<path d="${d}" stroke="var(--electric-deep)" stroke-width="1.5"/>${ends(d).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="var(--electric)"/>`).join('')}`).join(''), 'class="boot-roads"')).join('')}</div>
<div class="boot-words"><div aria-hidden="true">${mark}</div>
${svg(`0 0 ${wordmark.width} 100`, `<path fill="#fff" d="${wordmark.city}"/><path fill="${onDark.pulse}" d="${wordmark.ai}"/>`, 'class="boot-name" role="img" aria-label="CityPulse AI"')}
<p class="boot-promise">Your City. Your Voice. Smarter Decisions.</p>
<div class="boot-bar" aria-hidden="true"><i></i></div>
<p class="boot-note" role="status">Initializing City Intelligence…</p>
<noscript><style>.boot-bar,.boot-note{display:none}</style><p class="boot-promise">CityPulse AI needs JavaScript. Turn it on in the settings of your browser, then reload this page.</p></noscript>
<button type="button">Try again</button></div>
<div class="boot-city" aria-hidden="true"><svg class="boot-line" viewBox="0 0 1600 220" stroke="var(--vein-main)"><path d="${skyline}"/></svg><div class="boot-light"><span><svg class="boot-line" viewBox="0 0 1600 220" stroke="var(--electric)"><path d="${skyline}"/></svg></span></div></div>
</div>`

/** Every colour the styles ask for, taken from the dark half of the tokens. */
function colours(styles: string) {
  const dark = read('../styles/tokens.css').split("[data-theme='dark'] {")[1]!
  const known = new Map([...dark.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1]!, m[2]!]))
  const asked = new Set([...styles.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]!))
  return [...asked].filter((name) => known.has(name)).map((name) => `${name}:${known.get(name)}`).join(';')
}

const plain = (code: string, comment: RegExp) => code.replace(comment, '').replace(/\n\s*/g, '\n').trim()

export function bootPage() {
  const styles = plain(read('../styles/heartbeat.css') + read('./boot.css'), /\/\*[\s\S]*?\*\//g)
  return {
    style: `#boot{${colours(styles + markup)}}\n${styles}`,
    markup,
    script: plain(read('./boot.js'), /^\s*\/\/.*$/gm),
  }
}
