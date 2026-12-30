import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'

test(
  'Visi-Sonor pressure, pitch, twist, spatial motion, materials and polyphonic release',
  { timeout: 30000 },
  async (t) => {
    const source = stripTypeScriptTypes(
      await readFile(new URL('../src/sound.ts', import.meta.url), 'utf8'),
    )
    const browser = await chromium.launch({ args: ['--mute-audio', '--disable-webgl'] })
    t.after(() => browser.close())
    const page = await browser.newPage()
    const result = await page.evaluate(async (code) => {
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
      const { VelaSound } = await import(url)
      URL.revokeObjectURL(url)

      // Exercise the complete graph at audio rate without opening an output device.
      const sr = 48000
      const base = { midi: 57, x: 0.1, y: 0.38, size: 0.55, force: 0.13, speed: 0.06 }
      const settings = { volume: 0.78, space: 0, tone: 0, spread: 0 }
      async function render(seconds, options, actions) {
        const ctx = new OfflineAudioContext(2, seconds * sr, sr)
        const resume = ctx.resume.bind(ctx)
        ctx.resume = () => Promise.resolve()
        window.AudioContext = function () {
          return ctx
        }
        const synth = new VelaSound()
        synth.configure(options)
        const ready = synth.unlock()
        actions[0][1](synth)
        await ready
        const steps = actions.slice(1).map(([time, action]) =>
          ctx.suspend(time).then(() => {
            action(synth)
            return resume()
          }),
        )
        const audio = await ctx.startRendering()
        await Promise.all(steps)
        const left = audio.getChannelData(0),
          right = audio.getChannelData(1)
        function rms(start, end, samples = left) {
          let energy = 0
          for (let i = Math.round(start * sr); i < end * sr; i++) energy += samples[i] ** 2
          return Math.sqrt(energy / ((end - start) * sr))
        }
        function amplitude(hz, start, end, samples = left) {
          let re = 0,
            im = 0
          for (let i = Math.round(start * sr); i < end * sr; i++) {
            const angle = (2 * Math.PI * hz * i) / sr
            re += samples[i] * Math.cos(angle)
            im += samples[i] * Math.sin(angle)
          }
          return Math.hypot(re, im) / ((end - start) * sr)
        }
        let peak = 0
        for (let i = 0; i < left.length; i++)
          peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
        return { rms, amplitude, peak, right }
      }

      const main = await render(4, settings, [
        [0, (s) => s.start('a', base)],
        [0.58, (s) => s.move('a', { ...base, force: 0.95 })],
        [1.1, (s) => s.move('a', { ...base, midi: 69, x: 0.89, force: 0.9 })],
        [1.6, (s) => s.end('a')],
        [1.63, (s) => s.move('a', { ...base, midi: 60, force: 1 })],
      ])
      const colors = []
      for (let tone = 0; tone < 3; tone++) {
        const m = await render(1, { ...settings, tone }, [
          [0, (s) => s.start('t', { ...base, force: 0.7 })],
        ])
        colors.push([110, 220, 440, 660].map((hz) => m.amplitude(hz, 0.45, 0.9)))
      }
      const swell = await render(1.5, settings, [
        [0, (s) => s.start('s', base)],
        [0.75, (s) => s.configure({ ...settings, spread: 1 })],
      ])
      const rotation = await render(3, { ...settings, twist: -1 }, [
        [0, (s) => s.start('s', { ...base, force: 0.66, y: 0.63 })],
        [1.5, (s) => s.configure({ ...settings, twist: 1 })],
      ])
      const articulation = await render(2.3, settings, [
        [0, (s) => s.start('a', { ...base, y: 1, size: 0.1 })],
        [0.74, (s) => s.move('a', { ...base, y: 0, size: 1 })],
        [1.56, (s) => s.configure({ ...settings, volume: 0 })],
      ])
      const poly = await render(2, { ...settings, volume: 1, space: 0.88, spread: 0.91 }, [
        [
          0,
          (s) => {
            for (let i = 0; i < 8; i++)
              s.start(String(i), { ...base, midi: 42 + i * 3, x: i / 8, force: 0.98 })
          },
        ],
        [
          0.2,
          (s) => {
            for (let i = 0; i < 8; i++)
              s.move(String(i), { ...base, midi: 41.5 + i * 3, x: (8 - i) / 8, force: 0.89, speed: 0.9 })
          },
        ],
        [
          0.4,
          (s) => {
            for (let i = 0; i < 8; i++) s.end(String(i))
          },
        ],
        [0.88, (s) => s.panic()],
        [1.42, (s) => s.start('a', base)],
      ])
      const tap = await render(1.8, { ...settings, tone: 1, space: 1 }, [
        [
          0,
          (s) => {
            s.start('tap', base)
            s.end('tap')
          },
        ],
        [1.35, (s) => s.panic()],
      ])
      return {
        soft: main.rms(0.32, 0.55),
        firm: main.rms(0.8, 1),
        before: main.amplitude(220, 0.35, 0.55),
        panned: main.rms(1.32, 1.57, main.right) / main.rms(1.32, 1.57),
        shifted: main.amplitude(440, 1.32, 1.57, main.right),
        residual: main.amplitude(220, 1.32, 1.57, main.right),
        faded: main.rms(3.8, 3.99, main.right),
        colors,
        spread: swell.amplitude(660, 1.12, 1.48) / swell.amplitude(660, 0.4, 0.72),
        colorChange: articulation.amplitude(440, 1.2, 1.54) / articulation.amplitude(440, 0.4, 0.72),
        closed: [220, 440, 660, 880, 1100, 1320, 1540, 1760, 1980, 2200, 2420, 2640].map((hz) =>
          rotation.amplitude(hz, 0.6, 1.4),
        ),
        open: [220, 440, 660, 880, 1100, 1320, 1540, 1760, 1980, 2200, 2420, 2640].map((hz) =>
          rotation.amplitude(hz, 2.1, 2.9),
        ),
        muted: articulation.rms(1.88, 2.27),
        peak: poly.peak,
        bloom: poly.rms(0.67, 0.84),
        quiet: poly.rms(1.04, 1.38),
        recovered: poly.rms(1.5, 1.8),
        echoBefore: tap.rms(0.13, 0.16),
        echoAttack: tap.rms(0.163, 0.193),
        onset: tap.rms(0.001, 0.011),
        tail: tap.rms(0.95, 1.23),
        stopped: tap.rms(1.55, 1.74),
      }
    }, source)
    const overtoneEnergy = (bands) => bands.slice(4).reduce((power, a) => power + a * a, 0)
    assert.ok(overtoneEnergy(result.open) > overtoneEnergy(result.closed) * 4)
    assert.ok(Math.abs(result.open[0] / result.closed[0] - 1) < 0.2)
    console.log(
      'Single-voice RMS, soft to firm',
      result.soft.toFixed(3),
      result.firm.toFixed(3),
      'Five-to-twelve harmonic power ratio',
      (overtoneEnergy(result.open) / overtoneEnergy(result.closed)).toFixed(2),
      'Echo ratio',
      (result.echoAttack / result.echoBefore).toFixed(2),
      'Eight-voice peak',
      result.peak.toFixed(3),
    )
    assert.ok(result.soft > 0.005 && result.firm > result.soft * 1.75)
    assert.ok(result.before > 0.005 && result.shifted > 0.01 && result.shifted > 4 * result.residual)
    assert.ok(result.panned > 1.5 && result.faded < 0.0005)
    assert.ok(result.peak > 0.08 && result.peak < 0.96)
    assert.ok(result.bloom > 0.001 && result.quiet < 0.00001 && result.recovered > 0.01)
    assert.ok(result.onset > 0.001 && result.tail > 0.0001 && result.stopped < 0.00001)
    assert.ok(result.echoAttack > result.echoBefore * 1.1)
    console.log('Spread, size, muted level', result.spread, result.colorChange, result.muted)
    assert.ok(result.spread > 1.3 && result.colorChange > 1.5 && result.muted < 0.00001)
    const [aria, cipher, abyss] = result.colors
    assert.ok(aria[2] > cipher[2] && cipher[3] > aria[3] && abyss[0] > aria[0] * 5)
  },
)
