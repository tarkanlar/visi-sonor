import * as T from 'three'

// Metal surfaces use a positive roughness. Lacquer, horn and glass use a
// negative one. All coordinates are in the workshop's axial frame.
export type Alloy = [number, number, number, number, number?]
type Profile = [number, number]
export const tau = Math.PI * 2
const { sin, cos } = Math
type V = [number, number, number]
const pos = (x: number, r: number, a: number): V => [x, r * sin(a), r * cos(a)]

export const brass: Alloy = [0.93, 0.51, 0.18, 0.29]
export const gold: Alloy = [1, 0.71, 0.38, 0.18]
export const patina: Alloy = [0.43, 0.19, 0.075, 0.48]
export const copper: Alloy = [0.77, 0.3, 0.12, 0.27]
export const iron: Alloy = [0.2, 0.2, 0.186, 0.36]
export const black: Alloy = [0.023, 0.019, 0.015, 0.47]
export const ivory: Alloy = [0.92, 0.73, 0.45, -0.34]
export const bakelite: Alloy = [0.039, 0.021, 0.017, -0.52]
export const amber: Alloy = [1, 0.35, 0.045, -0.16, 2]
export const cyan: Alloy = [0.065, 0.92, 1, -0.16, 2]
export const slit: Alloy = [0.035, 0.72, 0.8, -0.15, 0.46]
export const fire: Alloy = [1, 0.24, 0.019, -0.14, 0.38]
export const crystal: Alloy = [0.34, 0.85, 1, -0.05, -1]

export class Forge {
  private data: number[] = []
  private triangles: number[] = []
  // Each axial component carries the ID of the drum that can move it.
  drum = -1
  material: Alloy = brass
  private v(p: V, n: V, ao = 1) {
    const id = this.data.length / 13
    const m = this.material
    this.data.push(p[0], p[1], p[2], n[0], n[1], n[2], m[0], m[1], m[2], m[3], m[4] ?? 0, this.drum, ao)
    return id
  }
  private quad(a: number, b: number, c: number, d: number) {
    this.triangles.push(a, b, c, b, d, c)
  }
  // Sweep the cross-section of a machined ring. Each edge is a planar
  // bevel with its own normal, including the lip at the ends of a drum.
  sweep(profile: Profile[], m: Alloy, n = 72, start = 0, end = tau, ao = 1) {
    this.material = m
    for (let i = 1; i < profile.length; i++) {
      const [x, r] = profile[i - 1],
        [x1, r1] = profile[i]
      const dx = x1 - x,
        dr = r1 - r,
        h = Math.hypot(dx, dr)
      const normal = -dr / h,
        side = dx / h
      for (let j = 0; j <= n; j++) {
        const a = start + ((end - start) * j) / n,
          u = sin(a),
          v = cos(a)
        const f: V = [normal, u * side, v * side]
        const b = this.v([x, r * u, r * v], f, ao)
        this.v([x1, r1 * u, r1 * v], f, ao)
        if (j) this.quad(b - 2, b - 1, b, b + 1)
      }
    }
  }
  band(x: number, r: number, w: number, m: Alloy) {
    this.sweep(
      [
        [x - w * 0.5, r],
        [x + w * 0.5, r],
      ],
      m,
    )
  }
  bead(x: number, r: number, w: number, m: Alloy, side = w * 0.5, n = 64) {
    const profile: Profile[] = []
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5 - 0.5) * Math.PI
      profile.push([x + sin(a) * w * 0.5, r + cos(a) * side])
    }
    this.sweep(profile, m, n)
  }
  // A short key on a cylindrical bed. The flat end walls and narrow facets
  // on all four edges catch the strip lights as a playing surface rotates.
  key(x: number, r: number, a: number, w: number, arc: number, h: number, b: number, m: Alloy, n = 3) {
    const l = x - w * 0.5,
      u = x + w * 0.5,
      s = a - arc * 0.5,
      e = a + arc * 0.5
    const k = b / r
    this.sweep(
      [
        [l, r - h],
        [l, r - b],
        [l + b, r],
        [u - b, r],
        [u, r - b],
        [u, r - h],
      ],
      m,
      n,
      s + k,
      e - k,
    )
    for (const sign of [-1, 1]) {
      const q = sign === 1 ? e : s,
        p = q - sign * k
      const wall: V = [0, sign * cos(q), -sign * sin(q)]
      const chamfer: V = [0, (sin(q) + wall[1]) * 0.7071, (cos(q) + wall[2]) * 0.7071]
      const i = this.v(pos(l, r - h, q), wall, 0.52)
      this.v(pos(u, r - h, q), wall, 0.52)
      this.v(pos(l, r - b, q), wall)
      this.v(pos(u, r - b, q), wall)
      this.quad(i, i + 1, i + 2, i + 3)
      this.v(pos(l, r - b, q), chamfer)
      this.v(pos(u, r - b, q), chamfer)
      this.v(pos(l + b, r, p), chamfer)
      this.v(pos(u - b, r, p), chamfer)
      this.quad(i + 4, i + 5, i + 6, i + 7)
    }
  }
  // A radial jewel in a turned brass collet, or a slotted steel screw.
  jewel(
    x: number,
    r: number,
    a: number,
    size: number,
    cap: Alloy,
    collar: Alloy = gold,
    screw = false,
    n = 12,
  ) {
    const y = sin(a),
      z = cos(a),
      normal: V = [0, y, z]
    const pt = (q: number, w: number, h: number): V => [
      x + w * size * cos(q),
      (r + h * size) * y + w * size * sin(q) * z,
      (r + h * size) * z - w * size * sin(q) * y,
    ]
    this.material = collar
    for (let j = 0; j <= n; j++) {
      const q = (j / n) * tau
      const f: V = [0.707 * cos(q), 0.707 * (y + sin(q) * z), 0.707 * (z - sin(q) * y)]
      const i = this.v(pt(q, 1, 0), f, 0.58)
      this.v(pt(q, 0.72, 0.31), f)
      if (j) this.quad(i - 2, i - 1, i, i + 1)
    }
    this.material = cap
    const center = this.v(pt(0, 0, screw ? 0.31 : 0.58), normal)
    for (let j = 0; j <= n; j++) {
      const q = (j / n) * tau
      const id = this.v(
        pt(q, 0.735, 0.31),
        screw ? normal : [0.8 * cos(q), 0.6 * y + 0.8 * sin(q) * z, 0.6 * z - 0.8 * sin(q) * y],
      )
      if (j) this.triangles.push(center, id - 1, id)
    }
    if (screw) {
      this.material = black
      const q = 3.22 * x + a
      const i = this.v(pt(q - 0.19, 0.68, 0.33), normal)
      this.v(pt(q + 0.19, 0.68, 0.33), normal)
      this.v(pt(q + 0.19 + Math.PI, 0.68, 0.33), normal)
      this.v(pt(q - 0.19 + Math.PI, 0.68, 0.33), normal)
      this.quad(i, i + 1, i + 2, i + 3)
    }
  }
  // Tube parallel to the main shaft.
  string(x0: number, x1: number, r: number, ang: number, d: number, m: Alloy) {
    const py = r * sin(ang),
      pz = r * cos(ang)
    this.material = m
    for (let j = 0; j <= 8; j++) {
      const q = (j / 8) * tau
      const n: V = [0, sin(q), cos(q)]
      const y = py + n[1] * d,
        z = pz + n[2] * d
      const i = this.v([x0, y, z], n)
      this.v([x1, y, z], n)
      if (j) this.quad(i - 2, i - 1, i, i + 1)
    }
  }
  // Enclose the staves with curved rails so they also catch light edge-on.
  arch(path: Profile[], angle: number, radius: number, m: Alloy) {
    this.material = m
    const y = sin(angle),
      z = cos(angle),
      n = 10
    for (let i = 0; i < path.length; i++) {
      const [x, r] = path[i]
      const [x0, r0] = path[Math.max(0, i - 1)]
      const [x1, r1] = path[Math.min(i + 1, path.length - 1)]
      const a = Math.atan2(r1 - r0, x1 - x0)
      for (let j = 0; j <= n; j++) {
        const q = (tau * j) / n,
          u = sin(q),
          v = cos(q) * cos(a)
        const nx = -cos(q) * sin(a),
          ny = y * v + z * u,
          nz = z * v - y * u
        const k = this.v([x + radius * nx, y * r + radius * ny, z * r + radius * nz], [nx, ny, nz])
        if (j && i) this.quad(k - n - 2, k - n - 1, k - 1, k)
      }
    }
  }
  pipe(mouth: [number, number][], m: Alloy) {
    this.material = m
    const n = 36
    // The crook tilts back towards the performer's mouth.
    const point = (s: number, r: number, a: number) => {
      const g = s / 0.962
      const c = Math.cos(g * 0.81),
        d = Math.sin(g * 0.81)
      const y = 1.04 + 1.188 * d,
        z = -0.136 - 1.188 * (1 - c)
      const x = -0.822 - 0.183 * s
      // Axis approximately (0,c,-d). Circular radius lies in (X, dY+cZ).
      const rad: V = [Math.cos(a), Math.sin(a) * d, Math.sin(a) * c]
      return {
        p: [x + r * rad[0], y + r * rad[1], z + r * rad[2]] as V,
        rad,
        axis: [-0.183, c, -d] as V,
      }
    }
    for (let i = 1; i < mouth.length; i++) {
      const [s, r] = mouth[i - 1],
        [s1, r1] = mouth[i]
      const dr = r1 - r,
        ds = s1 - s,
        h = Math.hypot(dr, ds)
      for (let k = 0; k <= n; k++) {
        let index = 0
        for (const [d, radius] of [
          [s, r],
          [s1, r1],
        ]) {
          const { p, rad, axis } = point(d, radius, (k * tau) / n)
          const normal = rad.map((v, ix) => (ds * v - dr * axis[ix]) / h) as V
          index = this.v(p, normal)
        }
        if (k) this.quad(index - 3, index - 2, index - 1, index)
      }
    }
  }
  build() {
    const g = new T.BufferGeometry()
    const buf = new T.InterleavedBuffer(new Float32Array(this.data), 13)
    g.setAttribute('position', new T.InterleavedBufferAttribute(buf, 3, 0))
    g.setAttribute('normal', new T.InterleavedBufferAttribute(buf, 3, 3))
    g.setAttribute('alloy', new T.InterleavedBufferAttribute(buf, 4, 6))
    g.setAttribute('pin', new T.InterleavedBufferAttribute(buf, 3, 10))
    g.setIndex(this.triangles)
    return g
  }
}
