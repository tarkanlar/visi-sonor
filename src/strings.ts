type XY = { x: number; y: number }
type Gate = { left: XY; side: number; last: number }

// Each moving fingertip carries a separate gate for every older string.
// Arm outside the dead band, sound at the line, re-arm on the other side.
// Even slow slides work without repeated attacks from sensor noise.
export class Strummer {
  private gates = new WeakMap<XY, Gate>()
  cross(a: XY, b: XY, from: XY, to: XY, now: number, elapsed: number) {
    const dx = b.x - a.x,
      dy = b.y - a.y
    const len = Math.hypot(dx, dy)
    if (len < 0.1) {
      this.gates.delete(b)
      return
    }
    const distance = (p: XY) => (dx * (p.y - a.y) - dy * (p.x - a.x)) / len
    const d0 = distance(from),
      d1 = distance(to)
    let gate = this.gates.get(b)
    if (!gate || gate.left !== a) {
      gate = { left: a, side: 0, last: -Infinity }
      this.gates.set(b, gate)
    }
    if (Math.abs(d0) > 0.017) gate.side = Math.sign(d0)
    if (!gate.side || gate.side * d0 <= 0 || gate.side * d1 > 0) return
    gate.side = 0
    if (now - gate.last < 72) return
    const k = d0 / (d0 - d1)
    const x = from.x + (to.x - from.x) * k,
      y = from.y + (to.y - from.y) * k
    const u = ((x - a.x) * dx + (y - a.y) * dy) / (len * len)
    if (u < 0.08 || u > 0.92) return
    gate.last = now
    return { u, x, y, speed: Math.min(1, (Math.abs(d0 - d1) * 325) / Math.max(6, elapsed)) }
  }
}
