import * as T from 'three'
import type { Star } from './field'
const tau = Math.PI * 2
const rand = Math.random
const vertexShader = `
 attribute vec3 light; attribute float radius;
 varying vec3 glow;
 uniform float uAspect,uPx;
 void main(){
 glow=light;
 gl_Position=vec4(position.x/uAspect,position.y,0.,1.);
 gl_PointSize=max(1.,radius*uPx);
 }
`
const frag = `varying vec3 glow;
 void main(){
 vec2 p=gl_PointCoord-.5;
 float r=length(p)*2.;
 float g=.0;
 if(r<1.)g=exp(-r*6.)*.45+exp(-r*r*95.)+.35*exp(-r*4.5-min(abs(p.x),abs(p.y))*230.);
 g*=1.-smoothstep(.55,1.,r);
 gl_FragColor=vec4(glow*g,1.);
 }`
const lineFrag = 'varying vec3 glow; void main(){gl_FragColor=vec4(glow,1.);}'
const pointFrag =
  'varying vec3 glow; void main(){vec2 p=gl_PointCoord-.5;gl_FragColor=vec4(glow*exp(-dot(p,p)*12.),1.);}'

function batch(size: number, kind: 'sun' | 'spark' | 'line') {
  const data = new Float32Array(7 * size)
  const storage = new T.InterleavedBuffer(data, 7)
  storage.setUsage(T.DynamicDrawUsage)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.InterleavedBufferAttribute(storage, 3, 0))
  geo.setAttribute('light', new T.InterleavedBufferAttribute(storage, 3, 3))
  geo.setAttribute('radius', new T.InterleavedBufferAttribute(storage, 1, 6))
  const uniforms = { uAspect: { value: 1 }, uPx: { value: 1 } }
  const mat = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: kind === 'sun' ? frag : kind === 'spark' ? pointFrag : lineFrag,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  })
  const object = kind === 'line' ? new T.LineSegments(geo, mat) : new T.Points(geo, mat)
  object.frustumCulled = false
  let cursor = 0
  return {
    object,
    put(x: number, y: number, color: T.Color, value: number, r = 1) {
      data[cursor++] = x
      data[cursor++] = y
      data[cursor++] = 0
      data[cursor++] = color.r * value
      data[cursor++] = color.g * value
      data[cursor++] = color.b * value
      data[cursor++] = r
    },
    commit(aspect: number, pixel: number) {
      uniforms.uAspect.value = aspect
      uniforms.uPx.value = pixel
      geo.setDrawRange(0, Math.min(size, cursor / 7))
      if (cursor > 0) {
        storage.clearUpdateRanges()
        storage.addUpdateRange(0, Math.min(cursor, data.length))
        storage.needsUpdate = true
      }
      cursor = 0
    },
  }
}
type Spark = {
  x: number
  y: number
  vx: number
  vy: number
  spin: number
  life: number
  decay: number
  radius: number
}
type Pulse = { x: number; y: number; f: number; age: number }
export class Trails {
  private core = batch(88, 'sun')
  private dust = batch(6200, 'spark')
  private strand = batch(34560, 'line')
  private motes: Spark[] = []
  private pulses: Pulse[] = []
  private pal = [new T.Color(), new T.Color(), new T.Color()]
  private white = new T.Color(1, 0.93, 0.8)
  private tint = new T.Color()
  private prev = new Map<string, Star>()
  private ripples = new Map<string, { u: number; age: number; force: number }>()
  pluck(id: string, u: number, force: number) {
    this.ripples.set(id, { u, age: 0, force })
  }
  points = new T.Group()
  lines = this.strand.object
  constructor() {
    this.points.add(this.core.object, this.dust.object)
  }
  emit(x: number, y: number, f: number) {
    this.pulses.push({ x, y, f, age: 0 })
    if (this.pulses.length > 20) this.pulses.shift()
    const sign = rand() > 0.5 ? 1 : -1
    for (let j = 0; j < 100 + f * 85; j++) {
      const angle = rand() * tau,
        speed = (0.04 + rand() ** 2 * 0.32) * (0.7 + f)
      this.motes.push({
        x,
        y,
        vx: Math.sin(angle) * speed,
        vy: Math.cos(angle) * speed,
        spin: sign * (rand() * 4),
        life: 1,
        decay: 0.53 + rand() * 0.95,
        radius: 1 + rand() * 2.1,
      })
    }
  }
  private getColor(x: number) {
    return this.tint
      .copy(this.pal[0])
      .lerp(this.pal[1], Math.min(1, x * 2))
      .lerp(this.pal[2], Math.max(0, 2 * x - 1))
  }
  update(stars: Star[], dt: number, t: number, aspect: number, pixel: number, mode: T.Vector3) {
    const { x: h, y: f, z: a } = mode
    this.pal[0].setRGB(.04*h+f+.15*a,.76*h+.15*f+.33*a,.87*h+.06*f+a)
    this.pal[1].setRGB(.36*h+f+.07*a,.97*h+.39*f+.65*a,.70*h+.08*f+a)
    this.pal[2].setRGB(h+f+.08*a,.64*h+.83*f+a,.24*h+.27*f+.69*a)
    const dot = this.dust.put,
      line = this.strand.put
    for (const [id, w] of this.ripples) if ((w.age += dt) > 0.75) this.ripples.delete(id)
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i]
      const prev = this.prev.get(s.id) ?? s
      const x = (2 * s.x - 1) * aspect,
        y = 1 - 2 * s.y,
        tint = this.getColor(s.id==='demo:guide0'?0:s.id==='demo:guide1'?1:s.x)
      const energy = s.force * 0.6 + 0.4
      this.core.put(x, y, tint, 1.49 + 3 * energy, 70 + 102 * energy)
      this.core.put(x, y, this.white, 3.5, 32 + 22 * energy)
      const n = Math.min(55, Math.floor(dt * (120 + energy * 150 + s.speed * 500)))
      for (let k = 0; k < n; k++) {
        const u = rand(),
          angle = rand() * tau
        const speed = 0.035 + rand() ** 3 * 0.126
        this.motes.push({
          x: s.x * u + prev.x * (1 - u),
          y: s.y * u + prev.y * (1 - u),
          vx: speed * Math.cos(angle),
          vy: speed * Math.sin(angle),
          spin: 5 + rand() * 6,
          life: 1,
          decay: 1 + rand(),
          radius: 1.35 + 1.75 * rand(),
        })
      }
      this.prev.set(s.id, { ...s })
      for (let k = 0; k < 3; k++) {
        let px = 0,
          py = 0
        const theta = t * (k % 2 ? 1 : -1) + k * 2.094
        const sn = Math.sin(theta),
          cs = Math.cos(theta)
        for (let q = 0; q <= 69; q++) {
          const u = q / 69,
            ang = t * 2 + u * tau * 0.84 + i
          const r = 0.045 + energy * 0.071 + 0.012 * k
          const dx = r * Math.sin(ang),
            dy = (0.37 + 0.1 * k) * r * Math.cos(ang)
          const xx = x + dx * cs - dy * sn,
            yy = y + dx * sn + dy * cs
          if (q > 0) {
            const b = 0.5 * u * u
            line(px, py, tint, b)
            line(xx, yy, tint, b)
          }
          px = xx
          py = yy
        }
        this.core.put(px, py, tint, 2, 22)
      }
      if (i === 0) continue
      const a = stars[i - 1]
      const ax = (2 * a.x - 1) * aspect,
        ay = 1 - 2 * a.y
      const dx = x - ax,
        dy = y - ay
      const dist = Math.hypot(dx, dy)
      const wave = this.ripples.get(s.id)
      // Bundles of vibrating filaments link neighbors. Pull them apart
      // for a wider bow and more audible shared harmonics.
      for (let k = 0; k < 10; k++) {
        let px = ax,
          py = ay
        for (let j = 1; j <= 88; j++) {
          const u = j / 88
          const ring = wave ? Math.abs(u - wave.u) - wave.age * 1.5 : 0
          const deflect = wave ? 0.062 * wave.force * Math.sin(ring * 22) * Math.exp(-5 * wave.age) : 0
          const d =
            (deflect +
              (k === 0
                ? 0
                : ((0.068 * Math.cos(k * 0.49 + t * 1.8) + 0.018 * Math.cos(14 * u + k * 0.35 - t * 5)) *
                    (1.2 + s.force)) /
                  (1 + dist * 0.45))) *
            Math.sin(Math.PI * u)
          const xx = ax + dx * u - dy * d,
            yy = ay + dy * u + dx * d
          const c = this.getColor(a.x + (s.x - a.x) * u)
          const shock = wave ? wave.force * Math.exp((-ring * ring) / 0.0017) * (1 - wave.age / 0.75) : 0
          const glow =
            (k === 0 ? 0.39 : 0.062) +
            0.18 * Math.pow(Math.max(0, Math.cos(u * 14 - t * 6 + i)), 9) +
            shock
          line(px, py, c, glow)
          line(xx, yy, c, glow)
          if (k === 0) dot(xx, yy, c, glow * 1.65, 2)
          px = xx
          py = yy
        }
      }
    }
    for (const id of this.prev.keys()) if (!stars.some((s) => s.id === id)) this.prev.delete(id)
    this.pulses = this.pulses.filter((p) => {
      p.age += dt
      if (p.age > 0.72) return false
      const progress = p.age / 0.72
      const r = (1 - (1 - progress) ** 3) * (0.124 + 0.23 * p.f)
      const x = (p.x * 2 - 1) * aspect,
        y = 1 - p.y * 2,
        b = (1 - progress) ** 3 * 0.88
      const c = this.getColor(p.x)
      let px = x + r,
        py = y
      for (let i = 1; i <= 96; i++) {
        const xx = x + r * Math.cos((i * tau) / 96),
          yy = y + r * Math.sin((i * tau) / 96)
        line(px, py, c, b)
        line(xx, yy, c, b)
        px = xx
        py = yy
      }
      this.core.put(x, y, c, 7 * b, 168)
      return true
    })
    if (this.motes.length > 5000) this.motes.splice(0, this.motes.length - 5000)
    let count = 0
    for (const p of this.motes) {
      p.life -= dt * p.decay
      if (p.life <= 0) continue
      this.motes[count++] = p
      const spin = p.spin * dt,
        atten = Math.exp(-1.6 * dt)
      const vx = p.vx,
        cs = Math.cos(spin),
        sn = Math.sin(spin)
      p.vx = (vx * cs - p.vy * sn) * atten
      p.vy = (vx * sn + p.vy * cs) * atten
      p.x += (p.vx * dt) / aspect
      p.y += p.vy * dt
      dot((p.x * 2 - 1) * aspect, 1 - 2 * p.y, this.getColor(p.x), p.life * p.life * 1.8, p.radius)
    }
    this.motes.length = count
    this.strand.commit(aspect, pixel)
    this.dust.commit(aspect, pixel)
    this.core.commit(aspect, pixel)
  }
}
