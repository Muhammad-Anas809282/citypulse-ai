/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { bootPage } from './src/boot/page.ts'

/** Writes the loading screen into index.html, and links the app's styles after it, so they cannot hold it up. */
const loadingScreen = (): Plugin[] => [
  {
    name: 'loading-screen',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const { style, markup, script } = bootPage()
        return html.replace('<!--boot-style-->', () => `<style>${style}</style>`).replace('<!--boot-->', () => `${markup}\n<script>${script}</script>\n<!--boot-end-->`)
      },
    },
  },
  {
    name: 'styles-after-loading-screen',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        // The two fonts of the first screen are asked for at once, so that they are there before the loading screen goes.
        const fonts = Object.keys(bundle ?? {}).filter((name) => /(archivo-headings|public-sans-latin-wght-normal)-[^/]*\.woff2$/.test(name))
        const ahead = fonts.map((name) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="/${name}">`).join('')
        const links: string[] = []
        const rest = html.replace(/[ \t]*<link rel="stylesheet"[^>]*>\n?/g, (link) => { links.push(link.trim()); return '' })
        return rest.replace('<!--boot-end-->', () => links.join('\n')).replace('<style>', () => `${ahead}<style>`)
      },
    },
  },
]

export default defineConfig({
  plugins: [react(), tailwindcss(), loadingScreen()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    rolldownOptions: {
      output: {
        // Libraries change rarely. Splitting them keeps returning visitors on cached files.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            // Only the public site scrolls with this one.
            { name: 'gsap', test: /node_modules[\\/](gsap|@gsap)[\\/]/ },
          ],
        },
      },
    },
  },
  // Only a live build asks for /api. While developing, that is the server on this computer.
  server: { port: 5180, strictPort: true, proxy: { '/api': 'http://localhost:8080' } },
  preview: { proxy: { '/api': 'http://localhost:8080' } },
  // Some tests wait for the simulated server's real delays, which take longer on a busy computer.
  test: { testTimeout: 15_000, include: ['tests/**/*.test.ts'] },
})
