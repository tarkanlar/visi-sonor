import { Trails } from './trails'
import * as T from 'three'
import { Machine } from './machine'
import ribbon from './ribbon.glsl?raw'
import sky from './sky.glsl?raw'
import finish from './finish.glsl?raw'

const flat = `varying vec2 vUv;
void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`
const fiber = `varying vec3 vColor;
varying float vAlpha;
void main(){
float value = vAlpha;
#ifdef SAND
  float radius = length(gl_PointCoord-.5)*2.;
  value *= 1.-smoothstep(0.,1.,radius);
#endif
gl_FragColor=vec4(vColor*value,1.);
}`
const stars = `uniform float uTime,uAspect,uPixel;
attribute vec3 hue;
varying vec3 star;
varying float glint;
void main(){
  float z=hue.x;
  vec2 p=position.xy + vec2(.014*sin(uTime*.075+position.z*15.),.008*cos(uTime*.12+z*24.));
  float d=pow(z,18.);
  star=mix(vec3(.12,.66,.61),vec3(1.,.64,.23),hue.y);
  star*= (.07+d*.4)*(.76+.32*sin(uTime*(1.2+z)+123.*hue.z));
  glint=step(.996,z);
  gl_PointSize=(.6+.88*z+1.5*d+13.*glint)*uPixel;
  gl_Position=vec4(p.x/uAspect,p.y,0.,1.);
}`
const starlight = `varying vec3 star; varying float glint;
void main(){
 vec2 q=gl_PointCoord-.5;
 float r=length(q);
 float br=exp(-r*r*(16.+glint*580.));
 if(glint>0.)br+=.25*exp(-r*7.)+exp(-min(abs(q.x),abs(q.y))*106.-r*9.);
 gl_FragColor=vec4(br*star,1.);
}`
const down = `uniform sampler2D uTex; varying vec2 vUv; uniform vec2 stepSize;
void main(){
  vec2 h=stepSize;
  vec3 col=texture2D(uTex,vUv+h).rgb+texture2D(uTex,vUv-h).rgb
   +texture2D(uTex,vUv+vec2(-h.x,h.y)).rgb+texture2D(uTex,vUv+vec2(h.x,-h.y)).rgb;
  gl_FragColor=vec4(max(vec3(0.),col*.25-.007),1.);
}`

export type Star = {
  id: string
  x: number
  y: number
  force: number
  speed: number
  age: number
  weight?: number
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
let seed = 7182
const rand = () => (seed = Math.imul(48271, seed) >>> 0) / 4294967296
const TAU = 2 * Math.PI
function geometry(points: Float32Array) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(points, 3))
  return g
}
function band(count: number, res: number, wide: boolean) {
  const a = new Float32Array(count * (res + 1) * 3)
  const indices = []
  for (let s = 0; s < count; s++) {
    const v = wide ? (rand() - 0.5) * 3.1 : ((s + rand() * 0.35) / count - 0.5) * 2
    for (let n = 0; n <= res; n++) {
      const k = s * (res + 1) + n
      a[k * 3] = (n / res) * TAU
      a[k * 3 + 1] = v
      a[k * 3 + 2] = s + 1
      if (n < res) indices.push(k, k + 1)
    }
  }
  const g = geometry(a)
  g.setIndex(indices)
  return g
}
function dust(count: number) {
  const data = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    data[3 * i] = rand() * TAU
    data[3 * i + 1] = (rand() - 0.5) * 2.45
    data[3 * i + 2] = rand() * 5000
  }
  return geometry(data)
}
function starfield() {
  const data = new Float32Array(1720 * 3),
    tint = new Float32Array(data.length)
  for (let i = 0; i < data.length; i += 3) {
    data[i] = (rand() - 0.5) * 5.2
    data[i + 1] = (rand() - 0.5) * 2.2
    data[i + 2] = rand()
    tint[i] = rand()
    tint[i + 1] = rand()
    tint[i + 2] = rand()
  }
  const g = geometry(data)
  g.setAttribute('hue', new T.BufferAttribute(tint, 3))
  return g
}

function createNoise() {
  const bytes = Uint8Array.from({ length: 256 * 256 }, () => Math.floor(rand() * 256))
  const tex = new T.DataTexture(bytes, 256, 256, T.RedFormat)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = tex.minFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

// Light accumulates before tone mapping. Smaller render targets bring a soft
// halo back to the narrowest lines without blurring their individual edges.
export class Field {
  private gl: T.WebGLRenderer
  private world = new T.Scene()
  private front = new T.Scene()
  private machine: Machine
  private cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 10)
  private composite = new T.Scene()
  private quad: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>
  private pyramids: T.WebGLRenderTarget[] = []
  private reduce: T.ShaderMaterial[] = []
  private film: T.ShaderMaterial
  private noise = createNoise()
  private fingers = Array.from({ length: 10 }, () => new T.Vector4())
  private mode = new T.Vector3(1, 0, 0)
  private goal = new T.Vector3(1, 0, 0)
  private gravity = new T.Vector2()
  private params = {
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uTurn: { value: 0 },
    uPixel: { value: 1 },

    uEnergy: { value: 0 },
    uSpan: { value: 0 },
    uPull: { value: this.fingers },
    uCount: { value: 0 },
    uMode: { value: this.mode },
    uGravity: { value: this.gravity },
    uNoise: { value: this.noise },
  }
  private last = 0
  private quality = 1
  private fps: number[] = []
  private anim = 2.6
  private flash = 0
  private paths = new Trails()
  private baseScale = 1
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  constructor(private canvas: HTMLCanvasElement) {
    this.gl = new T.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
      depth: false,
    })
    this.gl.autoClear = false
    this.machine = new Machine(this.gl)
    this.cam.position.z = 2
    const materials = (
      vertexShader: string,
      fragmentShader: string,
      defines: Record<string, number> = {},
    ) =>
      new T.ShaderMaterial({
        uniforms: this.params,
        defines,
        vertexShader,
        fragmentShader,
        depthWrite: false,
        depthTest: false,
        transparent: true,
        blending: T.AdditiveBlending,
      })
    const bg = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        vertexShader: flat,
        fragmentShader: sky,
        uniforms: this.params,
        depthWrite: false,
        depthTest: false,
      }),
    )
    this.world.add(bg, new T.Points(starfield(), materials(stars, starlight)))
    this.world.add(new T.LineSegments(band(106, 360, false), materials(ribbon, fiber)))
    this.world.add(new T.LineSegments(band(56, 280, true), materials(ribbon, fiber, { WISP: 1 })))
    this.world.add(new T.Points(dust(18000), materials(ribbon, fiber, { SAND: 1 })))
    this.front.add(new T.LineSegments(band(48, 320, false), materials(ribbon, fiber, { FRONT: 1 })))
    this.front.add(new T.LineSegments(band(140, 72, false), materials(ribbon, fiber, { LINK: 1 })))
    this.front.add(this.paths.points, this.paths.lines)
    this.front.children.forEach((o) => (o.frustumCulled = false))
    this.world.children.forEach((o) => (o.frustumCulled = false))
    const fp = this.gl.extensions.has('EXT_color_buffer_float')
    for (let i = 0; i <= 4; i++) {
      this.pyramids.push(
        new T.WebGLRenderTarget(1, 1, {
          type: fp ? T.HalfFloatType : T.UnsignedByteType,
          depthBuffer: i === 0,
        }),
      )
      if (i)
        this.reduce.push(
          new T.ShaderMaterial({
            vertexShader: flat,
            fragmentShader: down,
            depthTest: false,
            uniforms: {
              uTex: { value: this.pyramids[i - 1].texture },
              stepSize: { value: new T.Vector2() },
            },
          }),
        )
    }
    this.film = new T.ShaderMaterial({
      vertexShader: flat,
      fragmentShader: finish,
      depthTest: false,
      uniforms: {
        uLight: { value: this.pyramids[0].texture },
        uNear: { value: this.pyramids[2].texture },
        uFar: { value: this.pyramids[4].texture },
        uAspect: this.params.uAspect,
      },
    })
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.film)
    this.composite.add(this.quad)
    this.resize()
    new ResizeObserver(() => this.resize()).observe(canvas)
  }
  private resize() {
    const w = this.canvas.clientWidth || 1000,
      h = this.canvas.clientHeight || 700
    const pixel =
      Math.max(0.72, Math.min(Math.max(devicePixelRatio, 1.52), 1.8, Math.sqrt(2480000 / (w * h)))) *
      this.quality
    const pw = Math.round(w * pixel),
      ph = Math.round(h * pixel)
    this.gl.setSize(pw, ph, false)
    this.params.uAspect.value = w / h

    this.params.uPixel.value = Math.max(1, Math.min(1.85, pixel))

    this.baseScale = pixel
    this.pyramids.forEach((rt, i) => {
      rt.setSize(Math.ceil(pw / 2 ** i), Math.ceil(ph / 2 ** i))
      if (i < 4) this.reduce[i].uniforms.stepSize.value.set(0.61 / rt.width, 0.61 / rt.height)
    })
  }
  tone(n: number) {
    this.goal.set(+!n, +(n === 1), +(n === 2))
    this.flash = 0.32
  }
  strike(x: number, y: number, f: number) {
    this.flash = Math.min(1, this.flash + 0.13 + f * 0.35)
    this.paths.emit(x, y, f)
  }
  pluck(id: string, u: number, x: number, y: number, f: number) {
    this.strike(x, y, f)
    this.paths.pluck(id, u, f)
  }
  draw(
    now: number,
    stars: Star[],
    level: number,
    span: number,
    pulls = stars,
    twist = 0,
    cinema = false,
    sweep = 0,
  ) {
    if (document.hidden) {
      this.last = 0
      return
    }
    const dt = this.last ? Math.min(0.1, (now - this.last) * 0.001) : 0.016
    this.last = now
    if (this.quality > 0.75) {
      this.fps.push(dt)
      if (this.fps.length > 105) {
        if (this.fps.reduce((a, b) => a + b, 0) > 3.1) {
          this.quality *= 0.8
          this.resize()
        }
        this.fps.length = 0
      }
    }
    this.flash *= Math.exp(-dt * 5)
    const amp = clamp(level + 0.095 * stars.length + this.flash, 0, 1)
    const u = this.params
    u.uEnergy.value += (amp - u.uEnergy.value) * (1 - Math.exp(-dt * 10))
    u.uSpan.value += (span - u.uSpan.value) * (1 - Math.exp(-dt * 9))
    this.anim += dt * (this.reduced ? 0.09 : 0.67 + 0.54 * amp + 0.21 * this.mode.y)
    u.uTime.value = this.anim
    u.uTurn.value += (twist - u.uTurn.value) * (1 - Math.exp(-dt * 9))
    this.mode.lerp(this.goal, 1 - Math.exp(-dt * 4))
    u.uCount.value = Math.min(10, pulls.length)
    let x = 0,
      y = 0,
      weight = 0
    for (let i = 0; i < u.uCount.value; i++) {
      const star = pulls[i]
      const px = (star.x * 2 - 1) * u.uAspect.value,
        py = 1 - 2 * star.y
      const strength =
        (0.55 + star.force * 0.57 + star.speed * 0.25) *
        (1 - Math.exp(-star.age * 0.018)) *
        (star.weight ?? 1)
      weight += star.weight ?? 1
      this.fingers[i].set(px, py, strength, star.age * 0.001)
      x += px * strength
      y += py * strength
    }
    const k = 1 - Math.exp(-dt * 6)
    this.gravity.x += (x / Math.max(1, weight) - this.gravity.x) * k
    this.gravity.y += (y / Math.max(1, weight) - this.gravity.y) * k
    this.paths.update(stars, dt, this.anim, u.uAspect.value, this.baseScale, this.mode)
    this.gl.setRenderTarget(this.pyramids[0])
    if (!cinema) {
      this.gl.render(this.world, this.cam)
      this.machine.draw(
        this.gl,
        u.uAspect.value,
        this.anim,
        dt,
        stars,
        this.mode,
        u.uEnergy.value,
        span,
        u.uTurn.value,
        sweep,
      )
    } else {
      this.gl.setClearColor(0x000000, 1)
      this.gl.clear()
    }
    this.gl.render(this.front, this.cam)
    for (let i = 0; i < this.reduce.length; i++) {
      this.quad.material = this.reduce[i]
      this.gl.setRenderTarget(this.pyramids[i + 1])
      this.gl.render(this.composite, this.cam)
    }
    this.quad.material = this.film
    this.gl.setRenderTarget(null)
    this.gl.render(this.composite, this.cam)
  }
}
