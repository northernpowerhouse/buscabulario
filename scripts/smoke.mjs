// Looks up the stage 1 test words in a running build and saves screenshots.
// Usage: npx vite preview --port 4173 & node scripts/smoke.mjs [outDir]
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const out = process.argv[2] ?? 'scripts/out'
mkdirSync(out, { recursive: true })
const base = 'http://localhost:4173/buscabulario/'
const cases = [
  ['es-en', 'fuimos'], ['es-en', 'arbol'], ['es-en', 'coche'], ['es-en', 'ordenador'], ['es-en', 'casas'],
  ['en-es', 'computer'], ['en-es', 'went'], ['es-en', 'xqzvw'],
]

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'en-GB' })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(base)
for (const [dir, word] of cases) {
  const label = await page.locator('.direction span').textContent()
  if ((dir === 'es-en') !== label.startsWith('Spanish')) await page.getByRole('button', { name: 'Switch direction' }).click()
  await page.getByRole('searchbox').fill(word)
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await page.waitForFunction(() => !document.querySelector('.status'))
  const heads = await page.locator('article h2').allTextContents()
  const wr = await page.locator('a.wr').getAttribute('href')
  console.log(`${dir} ${word}: [${heads.join(', ')}] ${wr}`)
  await page.screenshot({ path: `${out}/${dir}-${word}.png`, fullPage: true })
}
console.log(errors.length ? `page errors: ${errors.join('; ')}` : 'no page errors')
await browser.close()
