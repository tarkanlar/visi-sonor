import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright'

test(
  'recorded demo shares one media clock and keeps live notes independent',
  { timeout: 60000 },
  async (t) => {
    const browser = await chromium.launch({ args: ['--mute-audio', '--disable-webgl'] })
    t.after(() => browser.close())
    const page = await browser.newPage()
    page.setDefaultTimeout(15000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(() => {
      // Real media playback continues while Chromium silences the output device.
      // Count every Web Audio voice source, including transient extra attacks.
      window.attacks = 0
      for (const node of [AudioBufferSourceNode, OscillatorNode]) {
        const start = node.prototype.start
        node.prototype.start = function (...args) {
          window.attacks++
          return start.apply(this, args)
        }
      }
    })
    await page.goto(new URL('../dist/index.html', import.meta.url).href)
    if (!(await page.locator('#recitals').count())) return t.skip('Local performance omitted')
    const demo = page.locator('#demo')
    const movie = page.locator('#recital')
    const seek = page.locator('#score input')
    const start = async (name, length) => {
      await page.waitForFunction(() => {
        const video = document.querySelector('#recital')
        return video && !video.paused && video.currentTime > 0 && video.readyState >= 2
      })
      assert.equal(await movie.count(), 1)
      assert.equal(await page.locator('body').getAttribute('data-recital'), name)
      assert.ok(Math.abs((await movie.evaluate((v) => v.duration)) - length) < 0.034)
      assert.equal(Number(await seek.getAttribute('max')), length)
      assert.equal(await demo.getAttribute('aria-pressed'), 'true')
      assert.ok(await seek.isVisible())
    }
    const stopped = async () => {
      await movie.waitFor({ state: 'detached' })
      assert.equal(await demo.getAttribute('aria-pressed'), 'false')
      assert.equal(await page.locator('body').getAttribute('data-recital'), null)
      assert.ok(await seek.isHidden())
    }
    const volume = () => movie.evaluate((v) => v.volume)
    const voices = () => page.locator('body').getAttribute('data-voices')
    const attacks = () => page.evaluate(() => window.attacks)

    if (await page.locator('#sample-bank').count()) {
      assert.equal(await page.locator('.material[aria-pressed="true"]').textContent(), 'Original')
      await page.keyboard.press('1')
      await page.keyboard.press('4')
      assert.equal(await page.locator('.material[aria-pressed="true"]').textContent(), 'Original')
    }
    if (await page.locator('#cinema[data-source]').count()) {
      const view = page.locator('#scene')
      assert.equal(await view.isVisible(), true)
      await view.click()
      await page.waitForFunction(() => {
        const loop = document.querySelector('#cinema')
        return !loop.hidden && loop.muted && loop.currentTime > 0
      })
      await view.click()
      assert.equal(await page.locator('#cinema').isHidden(), true)
    }
    await demo.click()
    await start('solo', 13.8)
    assert.equal(await volume(), 0.7)
    await page.locator('#volume').fill('42')
    assert.equal(await volume(), 0.42)
    await page.locator('#mute').click()
    assert.equal(await volume(), 0)
    assert.ok(await movie.evaluate((v) => v.muted))
    await page.locator('#mute').click()
    assert.equal(await volume(), 0.42)

    await seek.fill('6.25')
    await page.waitForFunction(() => {
      const v = document.querySelector('#recital')
      const position = Math.floor(v.currentTime).toString().padStart(2, '0')
      return (
        !v.seeking &&
        v.currentTime >= 6.25 &&
        document.querySelector('#score output').value.startsWith('0:' + position)
      )
    })
    const original = await movie.elementHandle()
    await original.evaluate((v) => {
      window.interrupted = false
      for (const event of ['seeking', 'pause', 'loadstart'])
        v.addEventListener(event, () => {
          window.interrupted = true
        })
    })
    for (const state of ['true', 'false']) {
      await page.keyboard.press('v')
      assert.equal(await page.locator('#split').getAttribute('aria-pressed'), state)
      const ratio = await page.locator('#surface').evaluate((el) => el.clientWidth / innerWidth)
      assert.ok(Math.abs(ratio - (state === 'true' ? 0.62 : 1)) < 0.005)
    }
    for (const opacity of ['1', '0']) {
      const before = await original.evaluate((v) => v.currentTime)
      await page.keyboard.press('m')
      await page.waitForFunction((time) => document.querySelector('#recital').currentTime > time, before)
      assert.equal(await original.evaluate((v) => v === document.querySelector('#recital')), true)
      assert.equal(await movie.evaluate((v) => v.style.opacity), opacity)
      assert.equal(await movie.evaluate((v) => !v.paused && !v.muted && v.volume === 0.42), true)
      assert.equal(await page.locator('#cinema').evaluate((v) => v.paused), true)
    }
    assert.equal(await page.evaluate(() => window.interrupted), false)
    assert.equal(await voices(), '0')
    assert.equal(await attacks(), 0)
    await page.keyboard.down('a')
    assert.equal(await voices(), '1')
    const live = await attacks()
    assert.ok(live > 0)
    assert.equal(await movie.evaluate((v) => v.paused), false)
    await page.keyboard.up('a')
    assert.equal(await voices(), '0')
    await demo.click()
    await stopped()
    assert.equal(await original.evaluate((v) => v.paused), true)

    if (await page.evaluate(() => !!JSON.parse(document.querySelector('#recitals').textContent).scene)) {
      await page.locator('#help').click()
      await page.locator('#play-scene').click()
      await start('scene', 71.8)
      await page.keyboard.press('Escape')
      await stopped()
      await page.keyboard.press('Shift+Enter')
      await start('scene', 71.8)
      assert.equal(await volume(), 0.42)
      await page.keyboard.press('Escape')
      await stopped()
    }
    await demo.click()
    await start('solo', 13.8)
    await movie.evaluate((v) =>
      v.addEventListener('ended', () => {
        window.endedNaturally = true
      }),
    )
    await seek.fill('13.5')
    await stopped()
    assert.equal(await page.evaluate(() => window.endedNaturally), true)
    assert.equal(await attacks(), live)
    assert.deepEqual(errors, [])
  },
)
