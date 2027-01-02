// Draws the PNG app icons from public/favicon.svg. Run after changing it: node scripts/icons.mjs
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'

// Phones cut their own corners, so these fill the square; "maskable" also needs a wide margin.
const square = readFileSync('public/favicon.svg', 'utf8').replace(' rx="14"', '')
const icons = [
  ['icon-180', 180, 1],
  ['icon-192', 192, 1],
  ['icon-512', 512, 1],
  ['icon-maskable-512', 512, 0.75],
]
const browser = await chromium.launch()
for (const [name, size, scale] of icons) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(
    `<body style="margin:0;height:100vh;display:grid;place-items:center;background:#b3261e">
      <div style="width:${size * scale}px;line-height:0">${square}</div></body>`,
  )
  await page.screenshot({ path: `public/${name}.png` })
  await page.close()
}
await browser.close()
