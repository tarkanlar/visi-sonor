import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { test } from 'node:test'

const file = new URL('../dist/index.html', import.meta.url).href
test('complete native gesture, playback, haptic opt-out, panic and tuning', async (t) => {
  const browser = await chromium.launch({ args: ['--mute-audio', '--disable-webgl'] })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 820, height: 560 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    window.ticks = 0
    window.webkit = {
      messageHandlers: {
        trackpad: { postMessage: (b) => window.velaMode(b, true) },
        pluck: { postMessage: () => window.ticks++ },
        fullscreen: { postMessage: () => {} },
      },
    }
    let frame,
      time = 0
    window.requestAnimationFrame = (fn) => {
      frame = fn
      return 1
    }
    performance.now = () => time
    window.advance = (span) => {
      time += span
      frame(time)
    }
  })
  await page.goto(file)
  assert.equal(await page.locator('#pumpit').count(), 0)
  const advance = (ms) => page.evaluate((ms) => window.advance(ms), ms)
  const state = () => page.evaluate(() => ({ ...document.body.dataset, ticks: window.ticks }))
  const press = (key) => page.keyboard.press(key)
  const send = (points) => page.evaluate((b) => window.velaContacts(b), points)
  const labels = await page.locator('.material').allTextContents()
  const hasOriginal = labels.includes('Original')
  const synth = ['Aria', 'Cipher', 'Abyss']
  assert.deepEqual(labels, hasOriginal ? ['Original', ...synth] : synth)
  const selected = () => page.locator('.material[aria-pressed=true]').textContent()
  assert.equal(await selected(), labels[0])
  if (hasOriginal)
    assert.equal(
      await page.locator('.material').first().getAttribute('title'),
      'Sampled from Magnifico’s performance (4)',
    )
  const samples = [
    [0.19, 0.5],
    [0.81, 0.5],
    [0.5, 0.19],
  ].map(([x, y], i) => ({ id: String(i), x, y, phase: 'began', force: 0.31, size: 0.44 }))
  const sweep = { ...samples[2], phase: 'moved', y: 0.8 }
  await send(samples)
  assert.equal((await state()).voices, '0')
  await press('t')
  await press('r')
  assert.equal((await state()).loop, 'armed')
  await send(samples)
  await advance(85)
  assert.equal((await state()).voices, '3')
  assert.equal((await state()).loop, 'recording')
  const original = await page.locator('.note').allTextContents()
  await send([{ ...samples[0], phase: 'moved', force: 1 }])
  assert.deepEqual(await page.locator('.note').allTextContents(), original)
  await send([sweep])
  assert.equal((await state()).plucks, '1')
  assert.equal((await state()).ticks, 1)
  await advance(185)
  await send(samples.map((p) => ({ ...p, phase: 'ended' })))
  assert.equal((await state()).voices, '0')
  await advance(350)
  await press('r')
  assert.equal((await state()).loop, 'playing')
  await advance(94)
  assert.equal((await state()).plucks, '2')
  assert.equal((await state()).ticks, 1)
  await press('Shift+l')
  assert.equal((await state()).loop, 'idle')
  await page.keyboard.down('Space')
  await press('a')
  assert.equal((await state()).voices, '1')
  await page.keyboard.up('Space')
  assert.equal((await state()).voices, '0')
  await press('Escape')
  assert.equal((await state()).armed, 'false')
  await page.evaluate(() => {
    for (const id of ['settings', 'haptics', 'magnet', 'close-settings'])
      document.getElementById(id).click()
  })
  assert.equal(await page.locator('#scale').isDisabled(), true)
  await press('t')
  await send(samples)
  await advance(150)
  await send([sweep])
  assert.equal((await state()).plucks, '3')
  assert.equal((await state()).ticks, 1)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  assert.equal((await state()).armed, 'false')
  assert.equal((await state()).voices, '0')
  for (const k of ['2', '3', '1']) {
    await press(k)
    assert.equal(await selected(), synth[Number(k) - 1])
  }
  await press('4')
  assert.equal(await selected(), labels[0])
  await page.evaluate(() => document.querySelector('.material[data-tone="2"]').click())
  assert.equal(await selected(), 'Abyss')
  await page.evaluate(() => document.querySelector('.material').click())
  assert.equal(await selected(), labels[0])
  await page.evaluate(() =>
    document.getElementById('demo').dispatchEvent(new MouseEvent('click', { altKey: true })),
  )
  for (let n = 0; n < 781; n++) await advance(1000 / 60)
  assert.equal((await state()).voices, '0')
  assert.ok(Number((await state()).plucks) > 3)
  assert.equal((await state()).ticks, 1)
  await press('t')
  await send(samples.slice(0, 2))
  await advance(45)
  await send([{ ...samples[1], phase: 'moved', y: 0.87 }])
  await advance(17)
  assert.ok(Number((await state()).twist) > 0.4)
  await press('Escape')
  await advance(18)
  assert.equal(Number((await state()).twist), 0)
  assert.deepEqual(errors, [])
})
