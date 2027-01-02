// Looks up the stage 1 test words in a running build, tries saving (stage 2) and saves screenshots.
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
page.on('pageerror', (e) => errors.push(`${e.name}: ${e.message} ${e.stack}`))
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
// Stage 2: look up twice, star, edit, reopen, back up and restore.
const check = (name, ok) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`)
  if (!ok) process.exitCode = 1
}
const search = async (p, word) => {
  await p.getByRole('searchbox').fill(word)
  await p.getByRole('button', { name: 'Search', exact: true }).click()
  await p.waitForFunction(() => !document.querySelector('.status'))
}
const card = (p, word) => p.locator(`.saved[data-word="${word}"]:visible`)

const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB', acceptDownloads: true })
let p = await context.newPage()
p.on('pageerror', (e) => errors.push(`${e.name}: ${e.message} ${e.stack}`))
p.on('dialog', (d) => d.accept())
await p.goto(base)
await search(p, 'arbol')
await card(p, 'árbol').waitFor()
await search(p, 'árbol')
await card(p, 'árbol').locator('.count', { hasText: '×2' }).waitFor()
check('looked up twice counts 2', true)
await card(p, 'árbol').locator('.star').click()
await card(p, 'árbol').locator('.summary').click()
await card(p, 'árbol').getByLabel('Note').pressSequentially('in the park')
const translation = card(p, 'árbol').getByLabel('Translation')
await translation.fill('tree')
await translation.press('Home')
await translation.pressSequentially('a big ')
check('typing mid-text keeps the cursor', (await translation.inputValue()) === 'a big tree')
await card(p, 'árbol').getByText('Choose the meaning to learn').click()
const second = card(p, 'árbol').locator('.meaning').nth(1)
await second.click()
await card(p, 'árbol').locator('.meaning.on').nth(0).and(second).waitFor()
const meaning = await translation.inputValue()
await translation.fill('my tree')
await p.screenshot({ path: `${out}/saved-edit.png`, fullPage: true })
check('choosing a meaning fills the translation', meaning !== 'a big tree' && meaning !== '')
await search(p, 'xqzvw')
await card(p, 'xqzvw').getByLabel('Type your own translation').fill('made up')
// Close straight after typing, then reopen.
await p.close()
p = await context.newPage()
p.on('pageerror', (e) => errors.push(`${e.name}: ${e.message} ${e.stack}`))
p.on('dialog', (d) => d.accept())
await p.goto(base)
await p.getByRole('button', { name: 'Words' }).click()
await card(p, 'árbol').waitFor()
check('translation survives reopening', (await card(p, 'árbol').locator('.translation').textContent()) === 'my tree')
check('star survives reopening', (await card(p, 'árbol').locator('.star').getAttribute('aria-pressed')) === 'true')
check('not-found word keeps typed translation', (await card(p, 'xqzvw').locator('.translation').textContent()) === 'made up')
await p.screenshot({ path: `${out}/words.png`, fullPage: true })

const download = p.waitForEvent('download')
await p.getByRole('button', { name: 'Save backup' }).click()
const file = `${out}/backup.json`
await (await download).saveAs(file)
await card(p, 'xqzvw').locator('.summary').click()
await card(p, 'xqzvw').getByRole('button', { name: 'Delete' }).click()
await card(p, 'xqzvw').waitFor({ state: 'detached' })
check('delete removes the word', true)
const other = await browser.newContext({ locale: 'en-GB' })
const q = await other.newPage()
q.on('pageerror', (e) => errors.push(`${e.name}: ${e.message} ${e.stack}`))
await q.goto(base)
await q.getByRole('button', { name: 'Words' }).click()
await q.locator('input[type=file]').setInputFiles(file)
await q.getByText('Restored: 2 added, 0 updated.').waitFor()
check('backup restores elsewhere', (await q.locator('.saved').count()) === 2)

await p.getByRole('button', { name: 'ES', exact: true }).click()
await p.getByLabel('Añadir a Estudiar cada palabra que busque').check()
// The database needs a moment to commit; an instant reload can beat it.
await p.waitForTimeout(500)
await p.reload()
await p.getByRole('button', { name: 'Palabras' }).click()
const auto = p.getByLabel('Añadir a Estudiar cada palabra que busque')
await auto.and(p.locator(':checked')).waitFor({ timeout: 5000 }).catch(() => {})
check('settings survive reload', await auto.isChecked())
await card(p, 'árbol').waitFor({ timeout: 5000 }).catch(() => {})
check('words listed after reload', (await card(p, 'árbol').count()) === 1)
await p.screenshot({ path: `${out}/words-es.png`, fullPage: true })

// Meanings with their use, and the Spain / Latin America setting.
await q.getByRole('button', { name: 'Look up' }).click()
const toEnglish = await q.locator('.direction span').textContent()
if (toEnglish.startsWith('Spanish')) await q.getByRole('button', { name: 'Switch direction' }).click()
await search(q, 'went')
const went = await card(q, 'went').locator('.translation').textContent()
check('"went" lists meanings with their use', went.startsWith('ir (to move') && went.split('\n').length === 3)
await q.screenshot({ path: `${out}/went.png`, fullPage: true })
const first = () => q.locator('article .words strong').first().textContent()
await search(q, 'bank')
const banks = await q.locator('article .words strong').allTextContents()
check('"bank" shows the river meaning too', banks.includes('banco') && banks.includes('orilla'))
await search(q, 'computer')
check('Spain word first by default', (await first()) === 'ordenador')
const example = await q.locator('article .senses li').first().locator('.example span').first().textContent()
check('examples sit under their meaning', /computer/i.test(example) && (await q.locator('article .tatoeba').count()) === 0)
await q.screenshot({ path: `${out}/computer-examples.png`, fullPage: true })
await q.getByRole('button', { name: 'Words' }).click()
await q.getByLabel('Spanish shown first').selectOption('latam')
await q.getByRole('button', { name: 'Look up' }).click()
check('Latin American word first when chosen', (await first()) === 'computadora')
await q.waitForTimeout(500)
await q.reload()
await q.getByRole('button', { name: 'Words' }).click()
await q.waitForTimeout(500)
check('region setting survives reload', (await q.getByLabel('Spanish shown first').inputValue()) === 'latam')

console.log(errors.length ? `page errors: ${errors.join('; ')}` : 'no page errors')
await browser.close()
