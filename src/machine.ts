import * as T from 'three'
import type { Star } from './field'
import { spindle, resonator, gimbal, globe, reed } from './machineParts'
import metal from './machineMetal.glsl?raw'
const vertexShader = `
 attribute vec4 alloy;
 attribute vec3 pin;
 uniform vec2 travel[16];
 varying vec3 vNormal,eye,local;
 varying vec4 metal;
 varying vec3 lamp;
 void main(){
   vec3 p=position,n=normal;
   float hot=0.;
   if(pin.y>-.5){
      vec2 reg=travel[int(pin.y+.1)];
      hot=reg.x;
      float a=reg.y;
      mat2 roll=mat2(cos(a),-sin(a),sin(a),cos(a));
      p.yz=roll*p.yz;
      n.yz=roll*n.yz;
      p.yz*=1.-.072*hot*max(0.,p.z);
   }
   vec4 mv=modelViewMatrix*vec4(p,1.);
   gl_Position=projectionMatrix*mv;
   eye=-mv.xyz;
   vNormal=normalMatrix*n;
   lamp=vec3(pin.x,hot,pin.z);
   metal=alloy;
   local=position;
 }`

function texture() {
  let seed = 4321
  const buf = Uint8Array.from(
    { length: 256 * 256 * 4 },
    () => ((seed = Math.imul(48271, seed) >>> 0) >>> 23) & 255,
  )
  const map = new T.DataTexture(buf, 256, 256, T.RGBAFormat)
  map.magFilter = map.minFilter = T.LinearFilter
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.needsUpdate = true
  return map
}

export class Machine {
  private room = new T.Scene()
  private eye = new T.PerspectiveCamera(19, 1, 0.2, 90)
  private body = new T.Group()
  private cage = new T.Group()
  private dial = new T.Group()
  private counter = new T.Group()
  private ball = new T.Group()
  private travel = Array.from({ length: 16 }, () => new T.Vector2())
  private keys = new Float32Array(16)
  private bend = new Float32Array(16)
  private uniforms = {
    travel: { value: this.travel },
    clock: { value: 0 },
    charge: { value: 0 },
    lightColor: { value: new T.Vector3() },
    finishMap: { value: texture() },
  }
  private rotation = 0
  private performance = 0
  constructor(_gl: T.WebGLRenderer) {
    const material = new T.ShaderMaterial({
      vertexShader,
      fragmentShader: metal,
      uniforms: this.uniforms,
      side: T.DoubleSide,
    })
    const mesh = (g: T.BufferGeometry) => new T.Mesh(g, material)
    const left = mesh(spindle(true))
    left.scale.x = -1
    this.body.add(
      left,
      mesh(spindle(false)),
      mesh(reed()),
      this.cage,
      this.dial,
      this.counter,
      this.ball,
    )
    this.cage.add(mesh(resonator()))
    this.dial.add(mesh(gimbal(0.91, true)))
    this.counter.add(mesh(gimbal(0.687, false)))
    this.ball.add(mesh(globe()))
    this.room.add(this.body)
  }
  draw(
    gl: T.WebGLRenderer,
    aspect: number,
    t: number,
    dt: number,
    stars: Star[],
    mode: T.Vector3,
    energy: number,
    spread: number,
    twist = 0,
    sweep = 0,
  ) {
    this.performance += (sweep - this.performance) * (1 - Math.exp(-dt * 4))
    const arc = this.performance
    const width = Math.max(14.93, aspect * 8.55)
    this.eye.position.z = (0.5 * width) / (Math.tan((19 * Math.PI) / 360) * aspect)
    // Portrait viewports move the camera back to fit the entire instrument.
    this.eye.far = Math.max(90, this.eye.position.z + 20)
    this.eye.aspect = aspect
    this.eye.updateProjectionMatrix()
    const hh = width / aspect,
      scale = Math.min(1, aspect / 1.32)
    this.body.position.set(0.41, -0.025 * hh + 0.056 * Math.sin(t * 1.26), 0)
    this.body.rotation.set(
      0.04 * Math.sin(0.47 * t) + arc * 0.11,
      0.437 + 0.033 * Math.sin(0.451 * t) + 0.074 * spread - 0.34 * arc,
      0.154 + 0.023 * Math.cos(0.61 * t) + 0.036 * twist + 0.255 * arc,
      'ZYX',
    )
    this.keys.fill(0)
    this.bend.fill(0)
    for (const s of stars) {
      const i = Math.min(15, Math.floor(16 * s.x))
      this.keys[i] = Math.max(this.keys[i], 0.48 + s.force * 0.61)
      this.bend[i] = (0.5 - s.y) * 1.15 + Math.sign(i - 7.5) * 0.19 * twist
    }
    for (let i = 0; i < 16; i++) {
      const q = this.travel[i]
      q.x += (this.keys[i] - q.x) * (1 - Math.exp(-dt * (q.x < this.keys[i] ? 44 : 6)))
      const a = this.bend[i] + (i < 8 ? -0.067 : -0.034) + 0.058 * Math.sin(1.4 * t + i * 0.69)
      q.y += (a - q.y) * (1 - Math.exp(-dt * 11))
    }
    this.rotation += dt * (0.27 + 1.61 * energy + 1.52 * spread + Math.abs(twist) * 1.6)
    this.cage.rotation.x = 0.056 * Math.sin(0.862 * t) + 0.93 * twist
    const phase = this.rotation + 2.62 * twist
    this.dial.rotation.set(phase, 0.24 * Math.sin(0.39 * t) + 0.75, phase * 0.52)
    this.counter.rotation.set(-phase * 2.4, 0.46 * Math.sin(0.47 * t) + 0.12, -phase * 0.73)
    this.ball.scale.setScalar(1 + 0.074 * Math.sin(t * 2.4) + 0.22 * energy)
    this.uniforms.clock.value = t
    this.uniforms.charge.value = energy
    this.uniforms.lightColor.value.set(
      0.027 * mode.x + mode.y + 0.18 * mode.z,
      0.83 * mode.x + 0.34 * mode.y + 0.42 * mode.z,
      0.98 * mode.x + 0.074 * mode.y + mode.z,
    )
    this.body.scale.setScalar(0.92 + scale * 0.08 + arc * 0.064)
    gl.clearDepth()
    gl.render(this.room, this.eye)
  }
}
