import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import { chromium } from 'playwright'

test(
  'Original plays recorded tones through bends, pressure, looping and release',
  { timeout: 30000 },
  async (t) => {
    const source = stripTypeScriptTypes(
      await readFile(new URL('../src/sound.ts', import.meta.url), 'utf8'),
    )
    const bank = await readFile(new URL('../local/original.json', import.meta.url), 'utf8').catch(
      (error) => {
        if (error.code === 'ENOENT') return null
        throw error
      },
    )
    const browser = await chromium.launch({ args: ['--mute-audio', '--disable-webgl'] })
    t.after(() => browser.close())
    const page = await browser.newPage()
    const result = await page.evaluate(
      async ({ source, bank }) => {
        if (bank) {
          const data = document.createElement('script')
          data.type = 'application/json'
          data.id = 'sample-bank'
          data.textContent = bank
          document.head.append(data)
        }
        const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
        const { VelaSound } = await import(url)
        URL.revokeObjectURL(url)
        const synth = new VelaSound()
        const available = synth.hasOriginal
        if (!bank || !available) return { available }

        const sr = 48000
        const ctx = new OfflineAudioContext(2, 12 * sr, sr)
        const resume = ctx.resume.bind(ctx)
        ctx.resume = async () => {}
        window.AudioContext = function () {
          return ctx
        }
        const loops = new Set()
        let oscillators = 0,
          sources = 0
        for (const C of [OscillatorNode, AudioBufferSourceNode]) {
          const original = C.prototype.start
          C.prototype.start = function (...args) {
            if (this instanceof OscillatorNode) oscillators++
            else if (this.buffer && this.buffer.length) {
              sources++
              if (this.loop) loops.add(this.buffer)
            }
            return original.apply(this, args)
          }
        }
        synth.configure({ tone: 3, space: 0, volume: 0.78, spread: 0, twist: 0 })
        await synth.unlock()
        const note = { midi: 55, x: 0.5, y: 0.4, size: 0.5, speed: 0, force: 0.1 }
        const held = { ...note, force: 0.92 }
        const started = []
        function strike(id, midi, voice) {
          const before = sources
          synth.start(id, { ...voice, midi })
          started.push(sources - before)
        }
        strike('body', 55, note)
        const actions = [
          [1.1, () => synth.move('body', held)],
          [4.5, () => synth.move('body', { ...held, midi: 62.5 })],
          [7.6, () => synth.end('body')],
          [9.3, () => strike('low', 48, held)],
          [10.1, () => strike('high', 67, held)],
          [11.4, () => synth.panic()],
        ]
        const tasks = actions.map(([at, action]) =>
          ctx.suspend(at).then(() => {
            action()
            return resume()
          }),
        )
        const buffer = await ctx.startRendering()
        await Promise.all(tasks)
        const channels = [buffer.getChannelData(0), buffer.getChannelData(1)]
        function rms(start, end) {
          let power = 0
          for (const samples of channels)
            for (let i = Math.round(sr * start); i < Math.round(sr * end); i++) power += samples[i] ** 2
          return Math.sqrt(power / (2 * sr * (end - start)))
        }
        // A sung/bowed clip has natural vibrato and multiple overtones.
        // Measure periodicity at the requested fundamental across both channels.
        function periodicity(start, end, midi) {
          const hz = 440 * 2 ** ((midi - 69) / 12)
          let xy = 0,
            xx = 0,
            yy = 0
          const lag = Math.round(sr / hz)
          for (const samples of channels)
            for (let i = Math.round(start * sr); i < end * sr; i++) {
              const a = samples[i],
                b = samples[i + lag]
              xy += a * b
              xx += a * a
              yy += b * b
            }
          return xy / Math.sqrt(xx * yy)
        }
        const before = periodicity(2, 4.4, 55),
          after = periodicity(5, 7.5, 62.5)
        const wrongBefore = periodicity(2, 4.4, 62.5),
          wrongAfter = periodicity(5, 7.5, 55)
        let peak = 0,
          step = 0,
          dropout = 1
        for (const samples of channels)
          for (let i = 1; i < samples.length; i++) {
            peak = Math.max(peak, Math.abs(samples[i]))
            step = Math.max(step, Math.abs(samples[i] - samples[i - 1]))
          }
        for (let n = 13; n < 75; n++) dropout = Math.min(dropout, rms(n / 10, (n + 1) / 10))
        // Test continuity of the slope across each PCM loop boundary.
        let seam = 0
        for (const clip of loops)
          for (let ch = 0; ch < clip.numberOfChannels; ch++) {
            const data = clip.getChannelData(ch)
            const slope = data[0] - data.at(-1)
            seam = Math.max(
              seam,
              Math.abs(slope - (data.at(-1) - data.at(-2))),
              Math.abs(slope - (data[1] - data[0])),
            )
          }
        return {
          available,
          seam,
          loops: loops.size,
          started,
          oscillators,
          before,
          after,
          wrongBefore,
          wrongAfter,
          soft: rms(0.23, 1),
          firm: rms(1.25, 2.7),
          tail: rms(9, 9.25),
          panic: rms(11.62, 12),
          peak,
          step,
          dropout,
        }
      },
      { source, bank },
    )
    assert.equal(result.available, bank !== null)
    if (!bank) {
      t.diagnostic('No local samples. Verified synth-only mode.')
      return
    }
    assert.ok(result.loops > 0 && result.seam < 0.1, 'smooth sample loop boundaries')
    assert.equal(result.oscillators, 0)
    assert.ok(
      result.started.every((count) => count > 0),
      'each new contact starts a sample',
    )
    assert.ok(result.soft > 0.001 && result.firm > 1.35 * result.soft, 'aftertouch should swell')
    assert.ok(result.before > 0.45 && result.before > result.wrongBefore + 0.15, 'initial pitch')
    assert.ok(result.after > 0.45 && result.after > result.wrongAfter + 0.15, 'fractional pitch bend')
    assert.ok(result.peak < 1 && result.dropout > result.firm * 0.04, 'clean continuous sustain')
    assert.ok(result.step < result.peak * 0.35, 'large adjacent-sample jump during playback')
    assert.ok(result.tail < result.firm * 0.08 && result.panic < 0.00001, 'release and panic')
  },
)
