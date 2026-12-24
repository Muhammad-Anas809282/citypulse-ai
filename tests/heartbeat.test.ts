import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bootPage, markup, skyline } from '@/boot/page'
import { markPaths } from '@/components/brand/mark'
import { loop, moving } from '@/store/heartbeat'

const rhythm = readFileSync('src/styles/heartbeat.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const bootCss = readFileSync('src/boot/boot.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const tokens = readFileSync('src/styles/tokens.css', 'utf8')
const page = bootPage()

/** Everything between the braces of each @keyframes. */
const keyframes = (css: string) => [...css.matchAll(/@keyframes ([\w-]+) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)].map((m) => ({ name: m[1]!, body: m[2]! }))
const changed = (body: string) => new Set([...body.matchAll(/(?:\{|;)\s*([\w-]+):/g)].map((m) => m[1]!))

describe('the heartbeat', () => {
  it('only ever changes transform and opacity, so it never lays out or repaints a page', () => {
    const frames = [...keyframes(rhythm), ...keyframes(bootCss)]
    expect(frames.length).toBe(9)
    for (const { body } of frames) expect([...changed(body)].filter((p) => !['transform', 'opacity', 'animation-timing-function'].includes(p))).toEqual([])
  })
  it('is calm: one beat takes longer than two seconds', () => {
    expect(loop).toBeGreaterThan(2000)
    expect(Number(rhythm.match(/--beat: ([\d.]+)s/)![1]) * 1000).toBe(loop)
  })
  it('rests for most of the loop, and is only taken away once everything has come to rest', () => {
    for (const { body } of keyframes(rhythm)) {
      // The last stop before 100%. From there on a part must keep the values it has at the end.
      const stops = [...body.matchAll(/([\d.%, ]+)\{/g)].flatMap((m) => m[1]!.split(',').map(parseFloat)).filter((at) => at < 100)
      expect((Math.max(...stops) / 100) * loop).toBeLessThanOrEqual(moving)
    }
    expect(moving / loop).toBeLessThan(0.4)
  })
  it('brightens at most twice in a beat', () => {
    const glow = keyframes(rhythm).find((k) => k.name === 'beat-glow')!.body
    const steps = [...glow.matchAll(/([\d.%, ]+)\{ opacity: ([\d.]+)/g)].flatMap((m) => m[1]!.split(',').map((at) => [parseFloat(at), Number(m[2])] as const)).sort((a, b) => a[0] - b[0]).map((s) => s[1])
    expect(steps.filter((v, i) => i > 0 && v > steps[i - 1]! && v > (steps[i + 1] ?? 0)).length).toBe(2)
  })
  it('ends with the approved drawing: every moving part is unseen at rest', () => {
    for (const part of ['living-glow', 'living-run', 'living-signal']) expect(rhythm).toMatch(new RegExp(`\\.${part} \\{[^}]*opacity: 0[; ]`))
  })
  it('can be stopped by hand, by the page and by the device', () => {
    expect(rhythm).toContain(":root[data-heartbeat='still']")
    expect(rhythm).toContain(':root[data-paused]')
    expect(rhythm).toContain('prefers-reduced-motion: reduce')
    expect(bootCss).toContain('prefers-reduced-motion: reduce')
  })
})

describe('the loading screen', () => {
  it('says what the owner asked for', () => {
    expect(markup).toContain('Initializing City Intelligence…')
    expect(markup).toContain('Your City. Your Voice. Smarter Decisions.')
  })
  it('needs nothing from anywhere', () => {
    expect(page.style + page.markup + page.script).not.toMatch(/url\(|\ssrc=|https?:|@import|fetch\(|import /)
  })
  it('is light enough to come with the first answer', () => {
    expect((page.style + page.markup + page.script).length / 1024).toBeLessThan(20)
  })
  it('takes every colour from the tokens', () => {
    expect(bootCss.match(/#[0-9a-f]{6}\b/g)).toBeNull()
    const asked = new Set([...(page.style + page.markup).matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]!).filter((n) => n !== '--beat' && n !== '--living-dot'))
    const given = page.style.match(/^#boot\{([^}]*)\}/)![1]!
    for (const name of asked) {
      expect(given).toContain(`${name}:`)
      expect(tokens).toContain(`${name}:`)
    }
  })
  it('draws the same mark as the logo', () => {
    expect(page.markup.split(markPaths.ring).length - 1).toBe(2)
    expect(page.markup.split(markPaths.pulse).length - 1).toBe(3)
  })
  it('has words for slow, offline and broken, and a way on', () => {
    for (const state of ['slow', 'offline', 'failed']) expect(page.script).toContain(`'${state}'`)
    expect(page.script).toContain('location.reload()')
    expect(page.markup).toContain('Try again')
    expect(page.markup).toContain('<noscript>')
  })
  it('steps back when the computer has too much to do, and leaves the bar running', () => {
    expect(page.script).toContain('dataset.calm')
    const rule = bootCss.match(/#boot\[data-calm\] :is\(([^{]*)\) \{ animation: none !important \}/)![1]!
    for (const part of ['.living *', '.boot-roads', '.boot-light']) expect(rule).toContain(part)
    expect(rule).not.toContain('boot-bar')
  })
  it('lets everything but the small bar rest between beats', () => {
    for (const { name, body } of keyframes(bootCss)) {
      if (name === 'boot-bar') continue
      const stops = [...body.matchAll(/([\d.%, ]+)\{/g)].flatMap((m) => m[1]!.split(',').map(parseFloat)).filter((at) => at < 100)
      expect(Math.max(...stops)).toBeLessThan(40)
    }
  })
  it('draws the city as one unbroken line', () => {
    expect(skyline.match(/M/g)).toHaveLength(1)
  })
})
