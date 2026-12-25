import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const fonts = readFileSync('src/styles/fonts.css', 'utf8')
const index = readFileSync('src/styles/index.css', 'utf8')

describe('the type', () => {
  it('sends a small heading font, with its licence beside it', () => {
    expect(statSync('src/assets/fonts/archivo-headings.woff2').size).toBeLessThan(25 * 1024)
    expect(readFileSync('src/assets/fonts/archivo-LICENSE.txt', 'utf8')).toContain('SIL Open Font License, Version 1.1')
  })
  it('covers the width and weights that headings use', () => {
    expect(fonts).toContain('font-stretch: 108%')
    expect(fonts).toContain('font-weight: 600 650')
    for (const [, weight] of index.matchAll(/font-weight: (\d+);/g)) expect([600, 650]).toContain(Number(weight))
    for (const [, stretch] of index.matchAll(/font-stretch: (\d+)%;/g)) expect(stretch).toBe('108')
  })
  it('covers the letters of English text, prices and quotes', () => {
    // A range in the style sheet such as U+0000-00FF, or one letter such as U+20AC.
    const ranges = fonts.match(/unicode-range: ([^;]+);/)![1]!.split(',').map((r) => r.replace('U+', '').split('-').map((n) => parseInt(n, 16)))
    for (const letter of 'Tell Karachi what’s broken. 2 days, 84% “fixed”…é') expect(ranges.some(([from, to = from]) => letter.codePointAt(0)! >= from! && letter.codePointAt(0)! <= to!)).toBe(true)
  })
  it('has a stand-in of the same size behind both fonts, so a late one moves nothing', () => {
    expect(index).toMatch(/--font-display: 'Archivo Variable', 'Heading stand-in'/)
    expect(index).toMatch(/--font-sans: 'Public Sans Variable', 'Body stand-in'/)
    expect(fonts.match(/size-adjust: [\d.]+%/g)).toHaveLength(2)
  })
})

describe('leaving a public page', () => {
  it('can still reach the two lists that GSAP forgets to clear', async () => {
    // If this fails after an update of GSAP, look again at letGoOf in SitePage.tsx: it may be needed no more, or differently.
    const observer = (await import('gsap/Observer')) as unknown as { _proxies: unknown; _scrollers: unknown }
    expect(Array.isArray(observer._proxies)).toBe(true)
    expect(Array.isArray(observer._scrollers)).toBe(true)
  })
})
