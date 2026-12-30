// Capture the included synth duet from an offline build with no private media.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const browser = await chromium.launch({
  args: [
    '--mute-audio',
    '--enable-gpu',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
  ],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 850 } })
  const failures = []
  page.on('pageerror', (e) => failures.push(e.message))
  await page.goto(new URL('../dist/index.html', import.meta.url).href)
  assert.equal(await page.locator('#recitals, #sample-bank, #cinema[data-source]').count(), 0)
  await page.waitForSelector('body[data-lesson="ready"]')
  await page.locator('#demo').click()
  await page.waitForSelector('body.practicing[data-voices="3"]')
  await mkdir('docs', { recursive: true })
  await page.screenshot({ path: 'docs/duet.jpg', quality: 92 })
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#demonstration').isVisible(), false)
  assert.deepEqual(failures, [])
} finally {
  await browser.close()
}
