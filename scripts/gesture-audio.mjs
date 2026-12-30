// The hand lesson and its audio share one set of simulated trackpad contacts.
// Render through the app's native input bridge, without a media player or speaker.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { practice } from '../src/lesson/motion.js'

const hz = 60
const rate = 48000

export function contactFrames(motion = practice, seconds = 18) {
  const down = new Set()
  return Array.from({ length: seconds * hz }, (_, frame) => {
    const { fingers } = motion(frame / hz)
    const batch = []
    fingers.forEach(({ x, z, pressure, age }, index) => {
      const id = String(index)
      const wasDown = down.has(id)
      if (age < 0 && !wasDown) return
      const phase = age < 0 ? 'ended' : wasDown ? 'moved' : 'began'
      if (phase === 'ended') down.delete(id)
      else down.add(id)
      batch.push({ id, phase, x: x / 143 + 0.5, y: z / 88.4 + 0.5, force: pressure, size: 0.58 })
    })
    return batch
  })
}

export async function renderGestureAudio(
  browser,
  outputPath,
  motion = practice,
  { seconds = 18, freePitch = false } = {},
) {
  const batches = contactFrames(motion, seconds)
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  try {
    await page.addInitScript(
      ({ hz, seconds, rate, freePitch }) => {
        const getContext = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          if (type.startsWith('webgl')) return null
          return getContext.call(this, type, ...args)
        }
        window.webkit = { messageHandlers: { trackpad: { postMessage() {} } } }
        const queue = new Map()
        let time = 0,
          ticket = 0
        performance.now = () => time
        window.requestAnimationFrame = (fn) => {
          queue.set(++ticket, fn)
          return ticket
        }
        window.cancelAnimationFrame = (id) => queue.delete(id)
        const context = new OfflineAudioContext(2, seconds * rate, rate)
        // Only our render loop advances the clock. An app unlock must not
        // accidentally resume the context between scheduling checkpoints.
        const resume = context.resume.bind(context)
        context.resume = async () => {}
        window.AudioContext = function () {
          return context
        }
        window.renderTouches = async (frames) => {
          const voice = document.querySelector('.material[aria-pressed="true"]')
          if (voice?.dataset.tone !== '3') throw Error('Build the app with the Original samples first')
          document.querySelectorAll('#keys button')[freePitch ? 0 : 2].click()
          const scale = document.querySelector('#scale')
          scale.value = '3'
          scale.dispatchEvent(new Event('change'))
          if (freePitch) document.querySelector('#magnet').click()
          if (
            document.querySelector('#scale-label').textContent !==
            (freePitch ? 'C Free pitch' : 'D Dorian')
          )
            throw Error('Unexpected trackpad tuning')
          window.velaMode(true, true)
          const stops = frames.map((_, n) => context.suspend(n / hz))
          const output = context.startRendering()
          let live = 0
          for (const [n, batch] of frames.entries()) {
            await stops[n]
            if (Math.abs(context.currentTime - n / hz) > 128 / rate)
              throw Error('Audio clock drift at step ' + n)
            time = (n * 1000) / hz
            window.velaContacts(batch)
            for (const touch of batch)
              live += Number(touch.phase === 'began') - Number(touch.phase === 'ended')
            // Advance pressure, twist and spread in the app's normal frame loop.
            const callbacks = [...queue.values()]
            queue.clear()
            for (const fn of callbacks) fn(time)
            if (Number(document.body.dataset.voices) !== live || document.body.dataset.recital)
              throw Error('Unexpected voice state at step ' + n)
            await resume()
          }
          const rendered = await output
          const bytes = new Uint8Array(rendered.length * 8)
          const view = new DataView(bytes.buffer)
          for (let c = 0; c < 2; c++) {
            const samples = rendered.getChannelData(c)
            for (let i = 0; i < samples.length; i++) view.setFloat32(i * 8 + c * 4, samples[i], true)
          }
          let data = ''
          for (let i = 0; i < bytes.length; i += 16384)
            data += String.fromCharCode(...bytes.subarray(i, i + 16384))
          return btoa(data)
        }
      },
      { hz, seconds, rate, freePitch },
    )
    await page.goto(new URL('../dist/index.html', import.meta.url).href)
    const raw = Buffer.from(
      await page.evaluate((frames) => window.renderTouches(frames), batches),
      'base64',
    )
    assert.deepEqual(errors, [])
    assert.equal(raw.length, seconds * rate * 8)
    let peak = 0
    for (let i = 0; i < raw.length; i += 4) peak = Math.max(peak, Math.abs(raw.readFloatLE(i)))
    assert.ok(peak > 0 && peak < 1, 'Invalid gesture audio peak ' + peak)
    await writeFile(outputPath, raw)
  } finally {
    await page.close()
  }
}
