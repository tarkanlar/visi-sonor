// Two resting fingertips establish a reference line. Integrate the smallest
// angular change in each frame so crossing the ±π boundary remains seamless.
type Touch = { id: string; x: number; y: number }
export class Rotation {
  private a = ''
  private b = ''
  private last = 0
  private amount = 0
  measure(points: Touch[]) {
    if (points.length < 2) {
      this.a = ''
      this.b = ''
      this.amount = 0
      return 0
    }
    const [a, b] = points
    const x = b.x - a.x,
      y = (b.y - a.y) * 0.74
    if (Math.hypot(x, y) < 0.047) {
      this.a = ''
      this.b = ''
      this.amount = 0
      return 0
    }
    const angle = Math.atan2(y, x)
    if (a.id !== this.a || b.id !== this.b) {
      this.a = a.id
      this.b = b.id
      this.amount = 0
    } else {
      const inc = angle - this.last
      this.amount = Math.max(
        -1,
        Math.min(1, this.amount + 1.4 * Math.atan2(Math.sin(inc), Math.cos(inc))),
      )
    }
    this.last = angle
    return Math.round(this.amount * 100) / 100
  }
}
