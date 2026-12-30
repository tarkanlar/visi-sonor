import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { chromium } from 'playwright'

test('default distribution is a self-contained synth without private recordings', async () => {
  const dist = new URL('../dist/', import.meta.url)
  const files = await readdir(dist)
  assert.deepEqual(files.sort(), ['NOTICES.txt', 'index.html'])
  const html = await readFile(new URL('index.html', dist), 'utf8')
  assert.doesNotMatch(
    html,
    /<script[^>]+id="(?:sample-bank|recitals)"|<video[^>]+data-source=|data:(?:audio|video)\//,
  )
  assert.match(html, /WebXR generic hand/)
})

test(
  'phone demo shows the instrument above both hands and returns to touch input',
  { timeout: 45000 },
  async (t) => {
    const browser = await chromium.launch({
      args: [
        '--mute-audio',
        '--enable-gpu',
        ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
      ],
    })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(new URL('../dist/index.html', import.meta.url).href)
    if ((await page.locator('body').getAttribute('data-renderer')) === 'fallback')
      return t.skip('WebGL unavailable')
    await page.waitForSelector('body[data-lesson="ready"]')
    await page.locator('#demo').tap()
    await page.waitForSelector('body.practicing[data-voices="3"]')
    const bounds = await Promise.all(
      ['#surface', '#fingering', '#instruction'].map((s) => page.locator(s).boundingBox()),
    )
    assert.ok(bounds[0].width >= 380 && bounds[1].width >= 380)
    assert.ok(bounds[1].y > bounds[0].height * 0.9)
    assert.ok(bounds[2].x >= 0 && bounds[2].x + bounds[2].width <= 390)
    await page.locator('#demo').tap()
    assert.equal(await page.locator('#demonstration').isVisible(), false)
    await page.touchscreen.tap(203, 340)
    assert.equal(await page.locator('body').getAttribute('data-voices'), '0')
    assert.deepEqual(errors, [])
  },
)

test('browser links to the standalone app and pauses keyboard notes while the download dialog is open', async (t) => {
  const browser = await chromium.launch({ args: ['--mute-audio', '--disable-webgl'] })
  t.after(() => browser.close())
  const page = await browser.newPage()
  await page.goto(new URL('../dist/index.html', import.meta.url).href)
  for (const width of [375, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 780 })
    const opener = page.getByRole('button', { name: 'Get the Mac app' })
    await opener.click()
    const info = page.getByRole('dialog', { name: 'Play on your trackpad' })
    assert.ok(await info.isVisible())
    const link = info.locator('#download-mac')
    assert.equal(
      await link.getAttribute('href'),
      'https://github.com/tarkanlar/visi-sonor/releases/latest/download/Visi-Sonor-macOS-universal.zip',
    )
    assert.equal(
      await info.locator('#mac-source').getAttribute('href'),
      'https://github.com/tarkanlar/visi-sonor#build-from-source',
    )
    await page.keyboard.down('a')
    assert.equal(await page.locator('body').getAttribute('data-voices'), '0')
    await page.keyboard.up('a')
    await page.keyboard.press('Escape')
    assert.equal(await info.isVisible(), false)
  }
  await page.keyboard.down('a')
  assert.equal(await page.locator('body').getAttribute('data-voices'), '1')
  await page.keyboard.up('a')
})
