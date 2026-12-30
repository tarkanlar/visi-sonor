/** One independently articulated fingertip. Pitch is fractional MIDI, all other
 * values are normalized. y=0 is the bright edge of the surface. */
export type Voice = { midi: number; x: number; y: number; force: number; size: number; speed: number }
export type SoundOptions = {
  tone: number
  space: number
  volume: number
  spread: number
  /** Relative two-finger rotation. −1 closes the vowel, +1 opens it. */
  twist?: number
}

const bound = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, Number.isFinite(n) ? n : a))
const pitch = (midi: number) => 440 * Math.pow(2, (bound(midi, 32, 92) - 69) / 12)

// One revolution of the clockwork takes one beat at ~92.3 BPM.
// The gesture performance shares this beat. All sources are synthesized.
const beat = 0.65
const materials = [
  // Aria. Soft bow under an initial strike, with a pair of beating
  // octaves and a second vocal tract a few cents above the string.
  {
    partials: [1, 0.094, -0.057, -0.014, 0.034, -0.024, 0.009, 0.021, -0.009],
    second: 2.0023,
    body: 0.46,
    bell: 3.007,
    glint: 5.032,
    bloom: 0.224,
    flutter: 0.56,
    pulse: 0.065,
    edge: 1.01,
    release: 0.379,
    sustain: 0.635,
    reed: 0.78,
    vibrato: 11,
    air: 0.093,
    warmth: 1,
    trim: 0.93,
  },
  // Cipher. A small bright mechanism with an escapement ticking
  // four times per beat and a fifth chiming over its struck glass.
  {
    partials: [1, -0.028, 0.083, 0.06, -0.031, -0.008, 0.016, -0.008, -0.014],
    second: 3.0011,
    body: 0.29,
    bell: 2.009,
    glint: 6.114,
    bloom: 0.049,
    flutter: 4 / beat,
    pulse: 0.42,
    edge: 1.39,
    release: 0.12,
    sustain: 0.29,
    reed: 0.17,
    vibrato: 1.7,
    air: 0.017,
    warmth: 1.45,
    trim: 0.97,
  },
  // Abyss. A large folded horn with a sympathetic pipe an octave below it.
  {
    partials: [1, 0.22, -0.14, -0.088, 0.093, 0.036, -0.027, -0.019, 0.015, 0.012, -0.009],
    second: 0.5006,
    body: 0.93,
    bell: 1.996,
    glint: 3.973,
    bloom: 0.302,
    flutter: 0.245,
    pulse: 0.105,
    edge: 0.81,
    release: 0.382,
    sustain: 0.735,
    reed: 0.65,
    vibrato: 4.3,
    air: 0.047,
    warmth: 0.8,
    trim: 0.77,
  },
]

function table(ctx: AudioContext, amplitudes: number[]) {
  const imaginary = Float32Array.from([0, ...amplitudes])
  return ctx.createPeriodicWave(new Float32Array(imaginary.length), imaginary, {
    disableNormalization: true,
  })
}

// Deterministic, decorrelated stereo reflections. The long tail loses high
// frequencies first. Generate once at setup and reuse for every finger.
function reflections(ctx: AudioContext) {
  const sr = ctx.sampleRate
  const room = ctx.createBuffer(2, Math.ceil(sr * 4.05), sr)
  let seed = 133479
  for (let channel = 0; channel < 2; channel++) {
    const data = room.getChannelData(channel)
    const decay = Math.exp(-1.79 / sr)
    let energy = 0,
      sample = 0,
      level = 1
    for (let i = Math.round(sr * 0.023); i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0
      const time = i / sr
      sample += (seed / 2147483648 - sample) * (0.51 / (1 + time * 3.7))
      data[i] = sample * level * Math.min(1, (time - 0.023) * 12)
      level *= decay
      energy += data[i] * data[i]
    }
    const scale = 0.57 / Math.sqrt(energy)
    for (let i = 0; i < data.length; i++) data[i] *= scale
    data[Math.round(sr * (0.016 + 0.008 * channel))] += 0.26
    data[Math.round(sr * (0.043 - 0.009 * channel))] -= 0.18
    data[Math.round(sr * (0.069 + 0.016 * channel))] += 0.12
  }
  return room
}

function spaceBus(
  ctx: AudioContext,
  bus: GainNode,
  master: GainNode,
  impulse: AudioBuffer,
  options: SoundOptions,
) {
  const send = ctx.createGain()
  const room = ctx.createConvolver()
  const wet = ctx.createGain()
  wet.gain.value = options.space * 0.87
  room.normalize = false
  room.buffer = impulse
  bus.connect(send)
  send.connect(room).connect(wet).connect(master)

  // Moving, tempo-locked reflections with a finite decay. The mechanical
  // voice sends a train of softer taps between the larger room reflections.
  const shade = ctx.createBiquadFilter()
  shade.type = 'lowpass'
  shade.frequency.value = 2950
  shade.Q.value = -3
  send.connect(shade)
  const clock = ctx.createGain()
  shade.connect(clock)
  clock.gain.value = options.tone === 1 ? 1 : 0
  for (const [beats, pan, amount, extra] of [
    [0.25, -0.54, 0.47, true],
    [0.5, 0.56, 0.39, true],
    [0.75, -0.35, 0.26, true],
    [1, 0.39, 0.14, true],
    [1.5, -0.42, 0.063, true],
    [0.75, 0.51, 0.23, false],
    [1.25, -0.61, 0.125, false],
  ] as const) {
    const delay = ctx.createDelay(1.1)
    delay.delayTime.value = beats * beat
    const echo = ctx.createGain()
    echo.gain.value = amount
    const stereo = ctx.createStereoPanner()
    stereo.pan.value = pan
    const input = extra ? clock : shade
    input.connect(delay).connect(echo).connect(stereo)
    stereo.connect(wet)
    stereo.connect(room)
  }
  return { send, wet, clock }
}

// Excite the formants from a band-limited pulse with a very quiet layer
// of moving air. The same buffer is read from a different offset per voice.
function wind(ctx: AudioContext) {
  let seed = 21841
  const air = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 1.11), ctx.sampleRate)
  const data = air.getChannelData(0)
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0
    data[i] = seed / 2147483648
  }
  return air
}

function engine(ctx: AudioContext, settings: SoundOptions) {
  const tables = materials.map((m) => table(ctx, m.partials))
  const air = table(ctx, [1, 0.12, -0.13, 0.085, 0.021])
  const bow = table(
    ctx,
    [1, 0.42, -0.24, 0.095, 0.2, -0.1, 0.12, 0.029, -0.08, 0.052, 0.062, -0.027, 0.023],
  )
  const ripple = table(ctx, [1, 0.13, -0.045])
  const pulse = table(
    ctx,
    Array.from({ length: 48 }, (_, i) => ((1 - 0.022 * Math.min(40, i)) * 0.73) / (1 + i * 0.14)),
  )
  const airBuffer = wind(ctx)
  const impulse = reflections(ctx)
  const bus = ctx.createGain()
  const master = ctx.createGain()

  // Zero look-ahead. Compress only the summits of dense chords and keep
  // sixfold input headroom before the shaper's hard ±1 domain.
  const ceiling = ctx.createWaveShaper()
  ceiling.curve = Float32Array.from({ length: 4097 }, (_, i) => {
    const x = (i - 2048) * (6 / 2048)
    const a = Math.abs(x)
    return a < 0.55 ? x : Math.sign(x) * (0.55 + 0.405 * Math.tanh((a - 0.55) / 0.405))
  })
  master.gain.value = settings.volume / 6
  const analyzer = ctx.createAnalyser()
  analyzer.fftSize = 512
  bus.connect(master).connect(ceiling).connect(analyzer).connect(ctx.destination)
  const space = spaceBus(ctx, bus, master, impulse, settings)
  return {
    ctx,
    tables,
    bow,
    air,
    ripple,
    pulse,
    airBuffer,
    impulse,
    bus,
    master,
    analyzer,
    space,
    played: false,
    serial: 0,
  }
}
type Engine = ReturnType<typeof engine>

// One attack per contact. A new pitch or pressure sample steers the same set
// of oscillators. Their phase and each layer's envelope keep running.
function excite(graph: Engine, settings: SoundOptions, first: Voice, cleanup: () => void) {
  const { ctx, tables, air, ripple, bus } = graph
  const t = ctx.currentTime
  const material = materials[settings.tone]
  const resonators = new Map<OscillatorNode, { ratio: number; stopTime: number }>()
  const touch = ctx.createGain()
  const color = ctx.createBiquadFilter()
  color.type = 'lowpass'
  color.Q.value = -1.5
  const gate = ctx.createGain()
  const position = ctx.createStereoPanner()
  color.connect(touch).connect(position).connect(gate).connect(bus)
  const startHz = pitch(first.midi)
  function partial(ratio: number, wave?: PeriodicWave, destination: AudioNode = color) {
    const oscillator = ctx.createOscillator()
    if (wave) oscillator.setPeriodicWave(wave)
    oscillator.frequency.value = startHz * ratio
    const envelope = ctx.createGain()
    envelope.gain.value = 0
    oscillator.connect(envelope).connect(destination)
    oscillator.start(t)
    resonators.set(oscillator, { ratio, stopTime: Infinity })
    return { oscillator, gain: envelope.gain }
  }

  const bowed = settings.tone === 0
  const root = partial(1, tables[settings.tone])
  root.gain.setValueAtTime(0, t)
  root.gain.linearRampToValueAtTime(settings.tone === 1 ? 1.1 : bowed ? 0.58 : 0.89, t + 0.006)
  root.gain.setTargetAtTime(
    settings.tone === 1 ? 0.18 : 0.47,
    t + 0.006,
    settings.tone === 1 ? 0.042 : 0.086,
  )
  root.gain.setTargetAtTime(material.sustain, t + 0.21, material.bloom)
  root.oscillator.detune.setValueAtTime(4 + 18 * bound(first.force), t)
  root.oscillator.detune.setTargetAtTime(0, t, 0.013)

  const swell = ctx.createGain()
  swell.connect(color)
  const halo = partial(material.second, air, swell)
  swell.gain.setValueAtTime(0, t)
  swell.gain.setTargetAtTime(material.body, t + 0.012, material.bloom)

  // Glancing upper modes ring briefly, leaving space for the bowed body.
  const contact = partial(material.bell)
  const edge = partial(material.glint)
  const sparkle = partial(2.0007)
  function strike(mode: typeof root, strength: number, decay: number) {
    mode.gain.setValueAtTime(0, t)
    const impulse = strength * (bowed ? 0.43 + 0.57 * bound(first.speed) : 1)
    mode.gain.linearRampToValueAtTime(impulse, t + 0.002)
    mode.gain.setTargetAtTime(0, t + 0.002, decay)
    mode.oscillator.detune.setValueAtTime(34 + 42 * bound(first.speed), t)
    mode.oscillator.detune.setTargetAtTime(0, t, 0.014)
    const state = resonators.get(mode.oscillator)!
    state.stopTime = t + 10 * decay
    mode.oscillator.stop(state.stopTime)
    mode.oscillator.onended = () => resonators.delete(mode.oscillator)
  }
  strike(contact, 0.315 * material.edge, 0.109)
  strike(edge, 0.195 * material.edge, 0.043)
  strike(sparkle, 0.32, 0.157)
  const sympathetic = partial(3.0004, air)

  // A separate, continuously excited resonator. Two bands morph from a
  // closed oo to an open ah, independently of pitch and oscillator phase.
  const throat = ctx.createGain()
  const choir = ctx.createGain()
  const reed = partial(1.0031, graph.pulse, throat)
  const airSource = ctx.createBufferSource()
  airSource.buffer = graph.airBuffer
  airSource.loop = true
  const breath = ctx.createGain()
  airSource.connect(breath).connect(throat)
  airSource.start(t, bound(first.x) * 0.94)
  reed.gain.setValueAtTime(0, t)
  reed.gain.setTargetAtTime(material.reed, t + 0.012, material.bloom * 0.83)
  choir.connect(color)
  function formant(q: number, level: number) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = q
    const mix = ctx.createGain()
    mix.gain.value = level
    throat.connect(filter).connect(mix).connect(choir)
    return filter.frequency
  }
  const firstPeak = formant(4.1, 1)
  const secondPeak = formant(5.7, 0.68)
  const sheen = formant(5.3, 0.34)

  // Only the vocal layer vibrates. Fingertip position and pitch set
  // slightly different rates to avoid locking the individual voices.
  const vibrato = ctx.createOscillator()
  vibrato.frequency.value = 4.65 + 0.8 * bound(first.x) + 0.22 * Math.sin(startHz)
  const depth = ctx.createGain()
  depth.gain.value = 0
  depth.gain.setTargetAtTime(material.vibrato, t + 0.148, 0.154)
  vibrato.connect(depth).connect(reed.oscillator.detune)
  vibrato.start(t)

  // Two slightly detuned ranks swell behind a breath. Their vibrato moves
  // in opposition to the reed. A short tap keeps its immediate, quiet onset.
  const bowedMix = ctx.createGain()
  if (bowed) {
    bowedMix.connect(color)
    const bow = partial(1.985, graph.bow, bowedMix)
    const silk = partial(4.016, air, bowedMix)
    bow.gain.setValueAtTime(0, t)
    bow.gain.setTargetAtTime(0.37, t + 0.06, 0.238)
    silk.gain.setValueAtTime(0, t)
    silk.gain.setTargetAtTime(0.168, t + 0.125, 0.295)
    const reverse = ctx.createGain()
    reverse.gain.value = -0.82
    depth.connect(reverse).connect(bow.oscillator.detune)
    depth.connect(silk.oscillator.detune)
    depth.connect(halo.oscillator.detune)
  }

  // The same slow contour modulates the pitch of the upper strand and
  // brightness of the body. Independent rates keep held chords in motion.
  const motion = ctx.createOscillator()
  motion.setPeriodicWave(ripple)
  const sway = ctx.createGain()
  const tremolo = ctx.createGain()
  motion.connect(sway).connect(halo.oscillator.detune)
  motion.connect(tremolo).connect(touch.gain)
  motion.start(t)

  let motionDepth = 0,
    resonance = 0
  let high = 0,
    width = 0,
    speed = 0,
    hz = 0,
    lastPitch = startHz
  let released = false
  let stoppedAt = Infinity
  let initialized = false
  let pressure = 0
  // Skip duplicate automation when only one gesture dimension changed.
  // setTargetAtTime already approaches its target until superseded.
  const targets = new Map<AudioParam, number>()
  function smooth(parameter: AudioParam, value: number, tau: number) {
    if (targets.get(parameter) === value) return
    targets.set(parameter, value)
    if (!initialized) parameter.value = value
    else parameter.setTargetAtTime(value, ctx.currentTime, tau)
  }
  // Moving one finger changes the sympathetic response of all others,
  // without restarting their pressure smoothing or frequency curves.
  function respond(spread: number, twist = 0) {
    // Rotate the pair to change both the vowel and the transmission of
    // upper harmonics. The cutoff floor keeps low notes dark but in tune.
    const vowel = bound(0.35 + 0.23 * high + 0.58 * twist + 0.12 * pressure)
    if (bowed)
      smooth(
        bowedMix.gain,
        (0.11 + 0.24 * width + 0.43 * high + 0.46 * vowel + 0.22 * pressure) *
          bound((220 / lastPitch) ** 0.38, 0.34, 1.32),
        0.052,
      )
    const peak = material.warmth
    smooth(firstPeak, (295 + 525 * vowel) * peak, 0.036)
    smooth(secondPeak, (810 + 545 * vowel) * peak, 0.041)
    smooth(sheen, (2140 + 935 * vowel) * peak, 0.043)
    smooth(
      choir.gain,
      0.4 + 0.32 * high + 0.23 * pressure + 0.11 * speed + 0.17 * width + 0.27 * twist,
      0.033,
    )
    smooth(breath.gain, material.air * (0.26 + 0.47 * pressure + speed + 0.31 * high), 0.037)
    smooth(
      color.frequency,
      Math.min(ctx.sampleRate * 0.41, Math.max(lastPitch * 1.4, hz * 2 ** (1.15 * twist))),
      0.018,
    )
    smooth(sway.gain, motionDepth + 6 * spread, 0.042)
    smooth(sympathetic.gain, spread * resonance, 0.086)
  }
  function steer(v: Voice, spread: number, twist = 0) {
    if (released) return
    const f = pitch(v.midi)
    if (f !== lastPitch) {
      for (const [oscillator, { ratio }] of resonators)
        oscillator.frequency.setTargetAtTime(f * ratio, ctx.currentTime, 0.012)
      lastPitch = f
    }
    high = 1 - bound(v.y)
    speed = bound(v.speed)
    const force = bound(v.force)
    width = bound(v.size)
    const openness = 0.09 + 0.64 * high + 0.19 * force + 0.12 * speed
    hz = 320 + f * 1.29 + (2600 + 3.8 * f) * openness ** 1.65 * material.edge
    const gain =
      (0.078 + 0.232 * force ** 0.85 + 0.039 * speed + 0.014 * width) *
      material.trim *
      bound((260 / f) ** 0.18, 0.67, 1.28)
    const touchTime = force > pressure ? 0.006 : 0.027
    smooth(touch.gain, gain, touchTime)
    smooth(tremolo.gain, material.pulse * gain * (0.62 + 0.38 * width), touchTime)
    smooth(position.pan, (bound(v.x) - 0.5) * 1.25, 0.021)
    smooth(
      motion.frequency,
      settings.tone === 1
        ? material.flutter
        : material.flutter * (0.72 + 0.39 * width + 0.32 * high) + speed * 1.7,
      0.045,
    )
    smooth(
      halo.gain,
      (bowed ? 0.075 + width * 0.55 + high * 0.65 : 0.18 + width * 0.41 + high * 0.53) + force * 0.11,
      0.043,
    )
    motionDepth = 2 + 6 * width + 5 * force + 11 * speed
    resonance = 0.13 + high * 0.12 + force * 0.09
    pressure = force
    respond(spread, twist)
    initialized = true
  }
  steer(first, settings.spread, settings.twist)
  root.oscillator.onended = () => {
    gate.disconnect()
    cleanup()
  }

  function release(cut = false) {
    const now = ctx.currentTime
    const tau = cut ? 0.005 : material.release * (0.84 + 0.27 * pressure)
    const releaseTime = cut ? now : Math.max(now, t + 0.015)
    const stop = releaseTime + tau * 8
    if (stop >= stoppedAt) return
    released = true
    stoppedAt = stop
    if (cut) gate.gain.cancelScheduledValues(now)
    gate.gain.setTargetAtTime(0, releaseTime, tau)
    motion.stop(stop)
    vibrato.stop(stop)
    airSource.stop(stop)
    for (const [source, state] of resonators) {
      if (state.stopTime <= stop) continue
      state.stopTime = stop
      source.stop(stop)
    }
  }
  return { steer, release, respond }
}

// The sample bank lives only inside the local build. Synchronous PCM decoding
// keeps the first tap playable offline even in a file-backed WKWebView.
type Clip = { name: string; hz: number; pcm: string }
type Bank = { rate: number; clips: Clip[] }
type Sample = { name: string; hz: number; buffer: AudioBuffer }
function localBank(): Bank | undefined {
  const text =
    typeof document === 'undefined' ? null : document.getElementById('sample-bank')?.textContent
  if (!text) return
  try {
    const data: Bank = JSON.parse(text)
    if (data.rate !== 32000 || data.clips.length !== 4) return
    if (
      !data.clips.every(
        (c, i) =>
          c.name === ['attack', 'low', 'body', 'lead'][i] &&
          c.hz > 0 &&
          typeof c.pcm === 'string' &&
          c.pcm.length > 2000,
      )
    )
      return
    return data
  } catch {
    return
  }
}
function loadClips(ctx: AudioContext, bank: Bank): Sample[] {
  return bank.clips.map(({ name, hz, pcm }) => {
    const bytes = atob(pcm)
    const buffer = ctx.createBuffer(2, bytes.length / 4, bank.rate)
    for (let c = 0; c < 2; c++) {
      const out = buffer.getChannelData(c)
      for (let i = 0, j = 2 * c; i < out.length; i++, j += 4) {
        const value = bytes.charCodeAt(j) | (bytes.charCodeAt(j + 1) << 8)
        out[i] = (value >= 32768 ? value - 65536 : value) / 32768
      }
    }
    return { name, hz, buffer }
  })
}

// Each finger has a separate attack and three continuously running, looped
// registers. Crossfade at constant power so a glide never retriggers the bow.
function sampled(
  graph: Engine,
  bank: Sample[],
  settings: SoundOptions,
  first: Voice,
  cleanup: () => void,
) {
  const { ctx } = graph
  const t = ctx.currentTime
  const startHz = pitch(first.midi)
  const gate = ctx.createGain()
  const touch = ctx.createGain()
  const pan = ctx.createStereoPanner()
  const warmth = ctx.createBiquadFilter()
  warmth.type = 'lowpass'
  warmth.Q.value = -1.4
  const presence = ctx.createBiquadFilter()
  presence.type = 'highshelf'
  const body = ctx.createGain()
  const accent = ctx.createGain()
  body.connect(warmth)
  accent.connect(warmth)
  warmth.connect(presence).connect(touch).connect(pan).connect(gate).connect(graph.bus)
  const rate = (frequency: number, hz: number) => bound(frequency / hz, 0.1, 12)
  const sources = bank.map(({ buffer, hz, name }) => {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = name !== 'attack'
    const mix = ctx.createGain()
    source.playbackRate.value = rate(startHz, hz)
    source.connect(mix).connect(source.loop ? body : accent)
    return { source, hz, mix: mix.gain }
  })
  // The captured 233 ms breath is a one-shot. Long notes never repeat it.
  // For fast taps, let the recorded edge speak above the longer swells.
  sources[0].mix.value = 0.46 + 0.29 * bound(first.speed) + 0.13 * bound(first.force)
  accent.gain.value = 1
  accent.gain.setTargetAtTime(0, t + 0.104, 0.048)
  body.gain.value = 0
  body.gain.linearRampToValueAtTime(0.33, t + 0.012)
  body.gain.setTargetAtTime(0.9, t + 0.012, 0.092)
  body.gain.setTargetAtTime(1, t + 0.32, 0.3)
  let released = false,
    stopped = Infinity,
    initialized = false
  let f = startHz,
    amount = 0,
    y = 0,
    size = 0,
    speed = 0
  const targets = new Map<AudioParam, number>()
  function approach(param: AudioParam, n: number, tau: number) {
    if (n === targets.get(param)) return
    targets.set(param, n)
    if (!initialized) param.value = n
    else param.setTargetAtTime(n, ctx.currentTime, tau)
  }
  function respond(spread: number, twist = 0) {
    if (released) return
    // The recorded sound supplies every partial. Open it up by changing
    // transmission of those partials as the fingers travel, turn and spread.
    const color = bound(
      0.055 + 0.6 * y + 0.18 * amount + 0.11 * size + 0.16 * speed + 0.12 * spread + 0.36 * twist,
    )
    approach(
      warmth.frequency,
      Math.min(
        ctx.sampleRate * 0.435,
        Math.max(f * 1.25, f * (1.28 + 12 * color ** 2) + 145 + 2350 * color ** 3),
      ),
      0.025,
    )
    approach(presence.frequency, Math.min(f * 1.8, 3600), 0.017)
    approach(presence.gain, -5.6 + 8.8 * color + twist * 2.8, 0.028)
  }
  function steer(v: Voice, spread: number, twist = 0) {
    if (released) return
    f = pitch(v.midi)
    amount = bound(v.force)
    y = 1 - bound(v.y)
    speed = bound(v.speed)
    size = bound(v.size)
    const volume =
      (0.105 + 0.805 * amount ** 0.83 + 0.066 * speed + 0.052 * size) *
      bound((250 / f) ** 0.175, 0.64, 1.3)
    approach(touch.gain, volume, 0.012)
    approach(pan.pan, (bound(v.x) - 0.5) * 0.93, 0.028)
    const lo = (bound(Math.log2(f / 128) / 0.68) * Math.PI) / 2
    const hi = (bound(Math.log2(f / 202) / 0.85) * Math.PI) / 2
    const gains = [0, Math.cos(lo), Math.sin(lo) * Math.cos(hi), Math.sin(hi)]
    sources.forEach(({ source, hz, mix }, i) => {
      approach(source.playbackRate, rate(f, hz), 0.013)
      if (i) approach(mix, gains[i], 0.024)
    })
    respond(spread, twist)
    initialized = true
  }
  steer(first, settings.spread, settings.twist)
  const offset = graph.serial++ * 0.137
  for (const { source } of sources) source.start(t, source.loop ? offset % source.buffer!.duration : 0)
  sources[1].source.onended = () => {
    gate.disconnect()
    cleanup()
  }
  function release(cut = false) {
    const now = ctx.currentTime
    const tau = cut ? 0.004 : 0.196 + 0.074 * amount
    const at = cut ? now : Math.max(t + 0.032, now)
    const end = at + tau * 8
    if (end >= stopped) return
    released = true
    stopped = end
    if (cut) gate.gain.cancelScheduledValues(now)
    gate.gain.setTargetAtTime(0, at, tau)
    for (const { source } of sources) source.stop(end)
  }
  return { steer, release, respond }
}

type Strand = ReturnType<typeof excite>

export class VelaSound {
  private readonly bank = localBank()
  readonly hasOriginal = !!this.bank
  private recordings?: Sample[]
  private settings: SoundOptions = { tone: 0, space: 0.55, volume: 0.75, spread: 0 }
  private graph?: Engine
  private live = new Map<string, Strand>()
  private tails = new Set<Strand>()
  private samples = new Float32Array(512)

  async unlock(): Promise<void> {
    if (!this.graph) {
      const ctx = new AudioContext({ latencyHint: 'interactive' })
      const ready = ctx.resume()
      this.graph = engine(ctx, this.settings)
      if (this.bank) this.recordings = loadClips(ctx, this.bank)
      await ready
    } else if (this.graph.ctx.state !== 'running') {
      await this.graph.ctx.resume()
    }
  }

  configure(options: SoundOptions): void {
    const next = {
      tone: options.tone === 3 ? (this.hasOriginal ? 3 : 0) : Math.round(bound(options.tone, 0, 2)),
      volume: bound(options.volume),
      space: bound(options.space),
      spread: bound(options.spread),
      twist: bound(options.twist ?? 0, -1, 1),
    }
    const graph = this.graph
    const prior = this.settings
    this.settings = next
    if (!graph) return
    const now = graph.ctx.currentTime
    if (next.volume !== prior.volume) graph.master.gain.setTargetAtTime(next.volume / 6, now, 0.015)
    if (next.space !== prior.space) graph.space.wet.gain.setTargetAtTime(next.space * 0.87, now, 0.034)
    if (next.tone !== prior.tone)
      graph.space.clock.gain.setTargetAtTime(next.tone === 1 ? 1 : 0, now, 0.018)
    if (next.spread !== prior.spread || next.twist !== prior.twist)
      for (const source of this.live.values()) source.respond(next.spread, next.twist)
  }

  private balance() {
    const graph = this.graph
    if (!graph) return
    const weight = this.live.size + this.tails.size * 0.27
    graph.bus.gain.setTargetAtTime(
      1 / Math.sqrt(1 + Math.max(0, weight - 1) * 0.43),
      graph.ctx.currentTime,
      0.024,
    )
  }

  start(id: string, v: Voice): void {
    const graph = this.graph
    if (!graph || !Number.isFinite(v.midi)) return
    graph.played = true
    this.end(id)
    if (this.live.size >= 12) {
      const oldest = this.live.keys().next()
      if (!oldest.done) this.end(oldest.value)
    }
    let strand: Strand
    const cleanup = () => {
      if (this.tails.delete(strand)) this.balance()
    }
    strand =
      this.settings.tone === 3 && this.recordings
        ? sampled(graph, this.recordings, this.settings, v, cleanup)
        : excite(graph, this.settings, v, cleanup)
    this.live.set(id, strand)
    this.balance()
  }

  move(id: string, v: Voice): void {
    if (Number.isFinite(v.midi)) this.live.get(id)?.steer(v, this.settings.spread, this.settings.twist)
  }

  end(id: string): void {
    const strand = this.live.get(id)
    if (!strand) return
    this.live.delete(id)
    strand.release()
    this.tails.add(strand)
    if (this.tails.size > 12) {
      const oldest = this.tails.values().next().value!
      this.tails.delete(oldest)
      oldest.release(true)
    }
    this.balance()
  }

  panic(): void {
    const graph = this.graph
    if (!graph?.played) return
    graph.played = false
    for (const strand of this.live.values()) strand.release(true)
    for (const strand of this.tails) strand.release(true)
    this.live.clear()
    this.tails.clear()
    // Keep the fades of the old attacks out of the *next* room. This also
    // flushes reflections when every finger has already left the pad.
    const old = graph.space
    const oldBus = graph.bus
    oldBus.disconnect(old.send)
    old.wet.gain.setTargetAtTime(0, graph.ctx.currentTime, 0.004)
    window.setTimeout(() => {
      old.wet.disconnect()
      oldBus.disconnect()
    }, 80)
    graph.bus = graph.ctx.createGain()
    graph.bus.connect(graph.master)
    graph.space = spaceBus(graph.ctx, graph.bus, graph.master, graph.impulse, this.settings)
  }

  level(): number {
    if (!this.graph) return 0
    this.graph.analyzer.getFloatTimeDomainData(this.samples)
    let sum = 0
    for (let i = 0; i < this.samples.length; i++) sum += this.samples[i] ** 2
    return Math.min(1, 7.6 * Math.sqrt(sum / this.samples.length))
  }
}
