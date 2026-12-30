import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright'
import { duet } from '../src/lesson/duet.js'
import { gesture, practice } from '../src/lesson/motion.js'
import { contactFrames } from '../scripts/gesture-audio.mjs'

test('the illustrated hand stays on the glass and the export follows every lesson contact', () => {
  const batches = contactFrames()
  assert.equal(batches.length, 1080)
  const down = new Set()
  const frames = Array.from({ length: 414 }, () => Array(9).fill(0.5))
  function check({ fingers }) {
    assert.equal(fingers.length, 2)
    for (const { x, z, age, height, pressure } of fingers) {
      assert.ok(Number.isFinite(age) && height >= 0)
      if (age < 0) assert.equal(pressure, 0)
      else {
        assert.equal(height, 0)
        assert.ok(Math.abs(x) <= 71.5 && Math.abs(z) <= 44.2)
        assert.ok(pressure > 0 && pressure <= 1)
      }
    }
  }
  frames.forEach((_, n) => check(gesture(n / 30, frames)))
  batches.forEach((batch, n) => {
    const motion = practice(n / 60)
    check(motion)
    for (const point of batch) {
      const finger = motion.fingers[Number(point.id)]
      assert.equal(down.has(point.id), point.phase !== 'began')
      if (point.phase === 'ended') down.delete(point.id)
      else down.add(point.id)
      assert.equal(point.force, finger.pressure)
      assert.equal(point.x, finger.x / 143 + 0.5)
      assert.equal(point.y, finger.z / 88.4 + 0.5)
    }
    motion.fingers.forEach((f, i) => assert.equal(down.has(String(i)), f.age >= 0))
  })
  assert.equal(down.size, 0)
})

test(
  'B teaches touch, pitch, pressure and chords, then restores tuning',
  { timeout: 60000 },
  async (t) => {
    const browser = await chromium.launch({
      args: ['--mute-audio', '--enable-gpu', '--use-angle=metal'],
    })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1060, height: 680 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(() => {
      window.webkit = {
        messageHandlers: { trackpad: { postMessage() {} }, fullscreen: { postMessage() {} } },
      }
      let time = 0,
        id = 0
      const queue = new Map()
      performance.now = () => time
      window.requestAnimationFrame = (fn) => {
        queue.set(++id, fn)
        return id
      }
      window.cancelAnimationFrame = (id) => queue.delete(id)
      window.step = (n) => {
        time = (n * 1000) / 60
        const callbacks = [...queue.values()]
        queue.clear()
        for (const fn of callbacks) fn(time)
      }
      // Give the actual app's gain envelopes a deterministic clock as well.
      const ctx = new OfflineAudioContext(2, 19 * 48000, 48000)
      window.resumeAudio = ctx.resume.bind(ctx)
      ctx.resume = async () => {}
      window.AudioContext = function () {
        return ctx
      }
      window.offline = ctx
    })
    await page.goto(new URL('../dist/index.html', import.meta.url).href)
    if (await page.evaluate(() => document.body.dataset.renderer === 'fallback')) {
      assert.deepEqual(errors, [])
      return t.skip('WebGL unavailable')
    }
    await page.waitForFunction(() => !!document.body.dataset.lesson, null, {
      polling: 50,
      timeout: 10000,
    })
    assert.equal(await page.locator('body').getAttribute('data-lesson'), 'ready')
    const tuning = () =>
      page.evaluate(() => [
        document.querySelector('#scale-label').textContent,
        document.querySelector('#scale').value,
        document.querySelector('#magnet').checked,
        document.querySelector('#scale').disabled,
      ])
    await page.evaluate(() => {
      document.querySelectorAll('#keys button')[5].click()
      const select = document.querySelector('#scale')
      select.value = '1'
      select.dispatchEvent(new Event('change'))
      document.querySelector('#magnet').click()
    })
    const previous = await tuning()
    assert.deepEqual(previous, ['F Free pitch', '1', false, true])
    await page.keyboard.press('b')
    assert.deepEqual(await tuning(), ['D Dorian', '3', true, false])
    const frames = [
      0, 32, 81, 124, 174, 218, 320, 389, 427, 461, 492, 524, 544, 583, 624, 696, 792, 887, 976, 997,
      1080,
    ]
    const { snapshots, quiet, firm } = await page.evaluate(async (frames) => {
      const ctx = window.offline
      const stops = frames.map((n) => ctx.suspend(n / 60))
      const rendered = ctx.startRendering()
      const snapshots = []
      for (const [i, n] of frames.entries()) {
        await stops[i]
        window.step(n)
        snapshots.push([
          Number(document.body.dataset.voices),
          document.querySelector('#demonstration').hidden
            ? null
            : document.querySelector('#instruction').textContent,
        ])
        await window.resumeAudio()
      }
      const audio = await rendered
      function rms(start, end) {
        let energy = 0
        for (let c = 0; c < 2; c++) {
          const channel = audio.getChannelData(c)
          for (let i = start * 800; i < end * 800; i++) energy += channel[i] ** 2
        }
        return Math.sqrt(energy / (1600 * (end - start)))
      }
      return { snapshots, quiet: rms(443, 461), firm: rms(531, 544) }
    }, frames)
    assert.deepEqual(
      snapshots.map((s) => s[0]),
      [0, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 2, 2, 2, 1, 0, 0],
    )
    assert.deepEqual(
      [...new Set(snapshots.map((s) => s[1]))],
      [
        'Touch without clicking',
        'Slide to change pitch',
        'Press harder to swell',
        'Add a second voice',
        'Twist to shape the tone',
        'Lift to let it ring',
        null,
      ],
    )
    assert.ok(quiet > 0 && firm > quiet * 1.5, 'Swell RMS ' + quiet + ' → ' + firm)
    assert.deepEqual(await tuning(), previous)
    assert.equal(await page.locator('#demo').getAttribute('aria-pressed'), 'false')
    if (await page.locator('#recitals').count()) {
      await page.keyboard.press('Enter')
      await page.waitForFunction(() => document.querySelector('#recital')?.readyState >= 2, null, {
        polling: 50,
        timeout: 15000,
      })
      const toggle = await page.evaluate(async () => {
        const movie = document.querySelector('#recital')
        movie.pause()
        await new Promise((resolve) => {
          movie.onseeked = resolve
          movie.currentTime = 5.5
        })
        const button = document.querySelector('#show-hand')
        return [0, 1, 2].map((i) => {
          if (i) button.click()
          window.step(1081 + i)
          return [
            document.querySelector('#demonstration').hidden,
            button.getAttribute('aria-pressed'),
            document.querySelector('#instruction').textContent,
            document.body.dataset.voices,
            movie.currentTime,
          ]
        })
      })
      assert.deepEqual(
        toggle,
        [false, true, false].map((hidden) => [hidden, String(!hidden), 'Spread for harmony', '0', 5.5]),
      )
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('#recital').count(), 0)
      assert.ok(await page.locator('#demonstration').isHidden())
    }
    assert.deepEqual(errors, [])
  },
)

test('two hands introduce the bass, melody and thumb, then release all three voices', () => {
  const down = new Set()
  const first = new Map()
  const batches = contactFrames(duet)
  assert.equal(batches.length, 1080)
  for (const [n, contacts] of batches.entries()) {
    const pose = duet(n / 60)
    for (const p of contacts) {
      const i = Number(p.id)
      if (!first.has(i)) first.set(i, n)
      assert.equal(down.has(i), p.phase !== 'began')
      if (p.phase === 'ended') down.delete(i)
      else down.add(i)
      const finger = pose.fingers[i]
      assert.equal(p.force, finger.pressure)
      assert.equal(p.x, finger.x / 143 + 0.5)
      assert.equal(p.y, finger.z / 88.4 + 0.5)
      assert.ok(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 && p.force >= 0 && p.force <= 1)
    }
    pose.fingers.forEach((f, i) => assert.equal(down.has(i), f.age >= 0))
    if (n === 840) assert.deepEqual(down, new Set([0, 1, 2]))
  }
  assert.deepEqual(
    [...first],
    [
      [2, 18],
      [0, 98],
      [1, 238],
    ],
  )
  assert.equal(down.size, 0)
})
