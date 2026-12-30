export type Point = {
  id: string
  x: number
  y: number
  force: number
  size: number
  phase: 'began' | 'moved' | 'ended' | 'cancelled'
}

type State = 'idle' | 'armed' | 'recording' | 'playing'
type Sample = { at: number; point: Point }
type Stroke = {
  start: number
  path: Sample[]
  peak: Point
  release: Sample
}

const MAX = 24_000
const MIN = 600
const STEP = 8 // Store at most 125 movement samples per second per finger.
const GRACE = 48 // Don't fire missed taps in a burst after a suspended frame.

// Seek directly to the finger pose at this phase. Long gaps mean that a
// finger rested in place, so never turn a long hold into an early glissando.
function pose(path: Sample[], at: number): Point {
  let lo = 0,
    hi = path.length
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (path[mid].at <= at) lo = mid
    else hi = mid
  }
  const a = path[lo],
    b = path[hi]
  if (!b || a.at === at || b.at - a.at > 100) return a.point
  const t = (at - a.at) / (b.at - a.at)
  const mix = (x: number, y: number) => x + (y - x) * t
  return {
    id: a.point.id,
    phase: 'moved',
    x: mix(a.point.x, b.point.x),
    y: mix(a.point.y, b.point.y),
    force: mix(a.point.force, b.point.force),
    size: mix(a.point.size, b.point.size),
  }
}

export class Orbit {
  private emit: (point: Point) => void
  private mode: State = 'idle'
  private origin = 0
  private fraction = 0
  private length = 0
  private loop: Stroke[] = []
  private take: Stroke[] = []
  private recording = new Map<string, Stroke>()
  private sounding = new Map<Stroke, Point>()
  private next = 0

  constructor(emit: (point: Point) => void) {
    this.emit = emit
  }

  get state(): State {
    return this.mode
  }
  get duration() {
    return this.length
  }
  get progress() {
    return this.fraction
  }
  get hasLoop() {
    return this.loop.length > 0
  }

  // Keep the previous loop intact until a new take is committed.
  record(now: number) {
    this.stop()
    this.origin = now
    this.mode = 'armed'
  }

  capture(input: Point, now: number) {
    if (input.id.startsWith('orbit:')) return
    if (this.mode === 'armed' && input.phase === 'began') {
      this.mode = 'recording'
      this.origin = now
    }
    if (this.mode !== 'recording') return
    const at = Math.max(0, now - this.origin)
    if (at >= MAX) return this.finish(now)
    this.fraction = at / MAX
    const stroke = this.recording.get(input.id)
    const point = { ...input, id: 'orbit:' + input.id }
    const sample = { at, point }
    if (point.phase === 'began') {
      if (stroke) return
      const start = { start: at, path: [sample], peak: point, release: sample }
      this.recording.set(input.id, start)
      this.take.push(start)
      return
    }
    if (!stroke) return
    if (point.phase !== 'moved') {
      stroke.release = sample
      this.recording.delete(input.id)
      return
    }
    if (point.force > stroke.peak.force) stroke.peak = point
    const path = stroke.path
    const prev = path[path.length - 1]
    if (path.length > 1 && Math.floor(at / STEP) === Math.floor(prev.at / STEP)) {
      path[path.length - 1] = sample
    } else {
      path.push(sample)
    }
  }

  finish(now: number) {
    if (this.mode === 'armed') return this.stop()
    if (this.mode !== 'recording') return
    const at = Math.min(MAX, Math.max(0, now - this.origin))
    for (const stroke of this.recording.values()) {
      const last = stroke.path[stroke.path.length - 1]
      stroke.release = { at, point: { ...last.point, phase: 'ended' } }
    }
    this.length = Math.max(MIN, at)
    this.loop = this.take
    this.play(now)
  }

  play(now: number) {
    this.stop()
    if (!this.hasLoop) return
    this.mode = 'playing'
    this.origin = now
    this.tick(now)
  }

  stop() {
    this.mode = 'idle'
    this.take = []
    this.recording.clear()
    this.fraction = 0
    this.next = 0
    this.silence()
  }

  clear() {
    this.stop()
    this.loop = []
    this.length = 0
  }

  private silence() {
    for (const point of this.sounding.values()) this.emit({ ...point, phase: 'cancelled' })
    this.sounding.clear()
  }

  tick(now: number) {
    const elapsed = Math.max(0, now - this.origin)
    if (this.mode === 'recording') {
      if (elapsed >= MAX) this.finish(now)
      else this.fraction = elapsed / MAX
      return
    }
    if (this.mode !== 'playing') return
    if (elapsed >= this.length) {
      // Preserve fast taps immediately before wrap, skipping whole missed cycles.
      if (elapsed - this.length <= GRACE) this.advance(this.length, elapsed - GRACE)
      else this.silence()
      this.origin += Math.floor(elapsed / this.length) * this.length
      this.next = 0
    }
    const at = elapsed % this.length
    this.fraction = at / this.length
    this.advance(at, at - GRACE)
  }

  private advance(at: number, cutoff: number) {
    // End old contacts first, including when a trackpad reuses finger IDs.
    for (const [stroke, previous] of this.sounding) {
      const ended = stroke.release.at <= at
      const quick = ended && stroke.start >= cutoff
      const point = quick && stroke.peak.force > previous.force ? stroke.peak : pose(stroke.path, at)
      if (point !== previous && (!ended || stroke.release.at >= cutoff)) {
        this.emit({ ...point, phase: 'moved' })
        this.sounding.set(stroke, point)
      }
      if (ended) {
        this.sounding.delete(stroke)
        this.emit({ ...stroke.release.point })
      }
    }
    while (this.next < this.loop.length && this.loop[this.next].start <= at) {
      const stroke = this.loop[this.next++]
      const ended = stroke.release.at <= at
      if (ended && stroke.start < cutoff) continue
      // A complete tap can fit between display frames. Keep its attack.
      const point = ended ? stroke.peak : pose(stroke.path, at)
      this.emit({ ...point, phase: 'began' })
      if (ended) this.emit({ ...stroke.release.point })
      else this.sounding.set(stroke, point)
    }
  }
}
