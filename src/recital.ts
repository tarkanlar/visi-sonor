import type { Star } from './field'
import { concertCenter } from './concert-camera'
import { gesture, concert, type Parts } from './lesson/index.js'
import { unit } from './tuning'

type Take = 'solo' | 'scene'
type Track = { fps: number; frames: number[][] }
const data = document.getElementById('recitals')?.textContent
const tracks: Partial<Record<Take, Track>> & { parts?: Parts } = data ? JSON.parse(data) : {}
export const hasSolo = !!tracks.solo
export const hasScene = !!tracks.scene
const parts = tracks.parts
const scene = tracks.scene
export const playConcert = parts && scene ? (t: number) => concert(t, parts, scene.frames) : undefined
export const hasConcert = !!playConcert
const clock = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')

// Only the recording makes sound. Measured spectral peaks (including overtones)
// create silent lights, separate from a player's contacts and loop recorder.
export class Recital {
  private video?: HTMLVideoElement
  private track?: Track
  private last = -1
  private dual = false
  private hit = -1
  private lights = new Map<number, Star>()
  private strip = document.querySelector<HTMLElement>('#score')!
  private seek = this.strip.querySelector('input')!
  private counter = this.strip.querySelector('output')!
  constructor() {
    this.seek.oninput = () => {
      if (this.video) this.video.currentTime = this.seek.valueAsNumber
    }
  }
  handMotion() {
    if (!this.video || !this.track) return
    if (playConcert) return playConcert(this.video.currentTime)
    if (this.track !== tracks.solo) return
    return gesture(this.video.currentTime, this.track.frames)
  }
  get active() {
    return !!this.video
  }
  start(name: Take, volume: number, cinema: boolean, done: (failed: boolean) => void) {
    const track = tracks[name]!
    const movie = document.createElement('video')
    movie.id = 'recital'
    movie.playsInline = true
    movie.disablePictureInPicture = true
    movie.setAttribute('aria-hidden', 'true')
    movie.src = name + '.mp4'
    document.getElementById('surface')!.before(movie)
    this.video = movie
    this.volume(volume)
    this.track = track
    this.view(cinema)
    this.strip.hidden = false
    this.strip.querySelector('span')!.textContent = name === 'solo' ? 'Opening solo' : 'Full scene'
    const length = track.frames.length / track.fps
    this.seek.max = String(length)
    this.seek.value = '0'
    this.counter.value = '0:00 / ' + clock(Math.round(length))
    this.strip.style.setProperty('--played', '0%')
    this.wave(track)
    document.body.dataset.recital = name
    const finish = (failed: boolean) => {
      if (this.video === movie) done(failed)
    }
    movie.onended = () => finish(false)
    movie.onerror = () => finish(true)
    void movie.play().catch(() => finish(true))
  }
  private wave({ frames }: Track) {
    let path = ''
    for (let i = 0; i < 216; ++i) {
      const a = Math.floor((i * frames.length) / 216)
      const b = Math.floor(((i + 1) * frames.length) / 216)
      let height = 1
      for (let j = a; j < b; j++)
        height = Math.max(height, Math.round(2 + 17 * frames[j][0] ** 1.8 + 3 * frames[j][1]))
      path += 'M' + (i * 5 + 2) + ',' + (24 - height) + 'v' + height * 2
    }
    for (const p of this.strip.querySelectorAll(':scope > div > svg > path')) p.setAttribute('d', path)
  }
  get split() {
    return this.dual
  }
  view(cinema: boolean, split = false) {
    this.dual = split
    document.body.classList.toggle('split', split)
    document.getElementById('split')!.setAttribute('aria-pressed', String(split))
    if (this.video) {
      this.video.style.opacity = cinema || split ? '1' : '0'
      if (!split) this.video.style.objectPosition = ''
    }
  }
  volume(value: number) {
    if (!this.video) return
    this.video.muted = value === 0
    this.video.volume = value
  }
  stop() {
    if (!this.video) return
    const movie = this.video
    this.view(false)
    this.video = this.track = undefined
    movie.pause()
    movie.remove()
    movie.removeAttribute('src')
    movie.load()
    this.lights.clear()
    this.last = this.hit = -1
    this.strip.hidden = true
    delete document.body.dataset.recital
  }
  read(strike: (x: number, y: number, force: number) => void) {
    if (!this.video || !this.track) return
    // The same clock drives playback and rendering, even after seeking or
    // a stalled video decode. RAF time is deliberately absent here.
    const t = this.video.currentTime
    if (this.dual || document.body.classList.contains('cinema')) {
      const center = concertCenter(t)
      const visible = this.video.clientWidth / (2.4 * this.video.clientHeight)
      this.video.style.objectPosition =
        (visible < 1 ? 100 * unit((center - visible / 2) / (1 - visible)) : 50) + '% 50%'
    }
    const { frames, fps } = this.track
    const p = Math.max(0, Math.min(t * fps, frames.length - 1))
    const i = Math.floor(p)
    const a = frames[i],
      b = frames[Math.min(i + 1, frames.length - 1)]
    const value = (j: number) => a[j] + (b[j] - a[j]) * (p - i)
    const level = value(0),
      pulse = value(1),
      air = value(2)
    const jump = this.last < 0 || t < this.last || t - this.last > 0.25
    if (jump) {
      this.lights.clear()
      this.hit = -1
    }
    const dt = jump ? 0 : t - this.last
    this.last = t
    this.seek.value = String(t)
    this.strip.style.setProperty('--played', (100 * p) / (frames.length - 1) + '%')
    const label = clock(t) + ' / ' + clock(Math.round(frames.length / fps))
    if (this.counter.value !== label) this.counter.value = label
    const stars: Star[] = []
    for (let n = 0; n < 3; ++n) {
      const hz = value(3 + 2 * n),
        weight = value(4 + 2 * n)
      const old = this.lights.get(n)
      if (level < 0.045 || weight < (old ? 0.065 : 0.14)) {
        this.lights.delete(n)
        continue
      }
      const force = unit(weight * 0.62 + level * 0.29 + pulse * 0.21)
      // Bow each octave into an arc. Light follows pitch horizontally,
      // and the balance of overtones, attack and level vertically.
      const x = 0.105 + 0.79 * unit(Math.log2(hz / 90) / 3.4)
      const phase = 1.04 * t + n * 2.26 + air * 1.3
      const y =
        0.55 -
        0.08 * n +
        0.145 * Math.sin(phase) * (0.45 + force * 0.7) +
        0.08 * (0.5 - air) -
        0.035 * pulse
      const k = old ? 1 - Math.exp(-dt * 11) : 1
      const star = {
        id: 'demo:light' + n,
        force,
        age: (old?.age ?? 0) + dt * 1000,
        x: (old?.x ?? 0) * (1 - k) + x * k,
        y: (old?.y ?? 0) * (1 - k) + y * k,
        speed: unit(pulse * 0.75 + Math.abs(x - (old?.x ?? x)) * 4),
      }
      this.lights.set(n, star)
      stars.push(star)
    }
    if (stars.length && t - this.hit > 0.27 && (pulse > 0.63 || this.hit < 0)) {
      const s = stars.reduce((best, next) => (best.force > next.force ? best : next))
      strike(s.x, s.y, s.force * (0.44 + pulse * 0.5))
      this.hit = t
    }
    const sweep = level * (0.56 + 0.44 * Math.sin(0.52 * t - 1.35))
    return {
      stars,
      sweep,
      level: level * 0.58 + 0.12 * pulse,
      spread: level * 0.82,
      turn: (air - 0.5) * 1.1 + 0.28 * Math.sin(t * 0.82),
    }
  }
}
