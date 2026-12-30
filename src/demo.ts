import type { Point } from './orbit'
import { unit } from './tuning'

// "Under the red sun", an original 20-beat miniature played on the same
// touch surface as the player. Beat, duration, scale step, height, pressure,
// optional lateral bend (in scale steps), vertical arc and final rise.
const strokes = [
  // Open fifths. The third contact sweeps through the string in one pass.
  [0, 4, 0, 0.59, 0.56, 0, -0.14],
  [0.46, 3.38, 8, 0.54, 0.43, 0, 0.22],
  [1.16, 1.8, 6, 0.735, 0.38, 0, 0.015, 0.49],
  [2.96, 0.44, 10, 0.32, 0.46],
  [3.47, 0.43, 9, 0.42, 0.31],

  // Answer on F. An inner voice bends while the two hands fan apart.
  [4, 3.82, 1, 0.72, 0.56, 0, 0.29],
  [4.44, 2.73, 9, 0.27, 0.38, 0, -0.29],
  [5, 1.95, 7, 0.38, 0.5, 1, 0.16],
  [6.5, 0.42, 11, 0.33, 0.36],
  [7.04, 0.56, 8, 0.41, 0.46],
  [7.58, 0.28, 6, 0.63, 0.27],

  // The high register answers the short notes with one long descending glide.
  [8, 3.78, 2, 0.6, 0.6, 0, -0.12],
  [8.09, 3.44, 5, 0.47, 0.35, 0, 0.19],
  [8.46, 0.53, 9, 0.54, 0.4],
  [9.03, 0.41, 10, 0.35, 0.43],
  [9.52, 2.23, 12, 0.45, 0.47, -2, 0.21],
  [11.4, 0.43, 7, 0.42, 0.33],

  // The pulse quickens under a softly turning arch.
  [12, 3.5, 3, 0.71, 0.55, 0, 0.3],
  [12.24, 2.76, 8, 0.37, 0.4, 0, -0.23],
  [12.94, 0.69, 13, 0.27, 0.42],
  [13.7, 0.39, 12, 0.35, 0.29],
  [14.04, 0.37, 11, 0.47, 0.32],
  [14.52, 0.42, 10, 0.58, 0.43],
  [15.24, 0.4, 8, 0.48, 0.3],

  // A rolled D-minor chord, then let the resonators decay on their own.
  [16, 2.99, 0, 0.7, 0.52, 0, 0.07],
  [16.09, 2.76, 5, 0.47, 0.35, 0, 0.24],
  [16.28, 2.42, 8, 0.56, 0.39, 0, -0.13],
  [16.62, 1.77, 11, 0.4, 0.36, 0, 0.19],
  [17.49, 1.59, 15, 0.35, 0.22, 0, -0.12],
]
const beat = 650
export const duration = 20 * beat
export function gestures(elapsed: number): Pick<Point, 'id' | 'x' | 'y' | 'force' | 'size'>[] {
  const points = []
  for (let n = 0; n < strokes.length; n++) {
    const [t, len, step, y, force, bend = 0, arc = 0, rise = 0] = strokes[n]
    const a = (elapsed / beat - t) / len
    if (a < 0 || a >= 1) continue
    const v = unit((a - 0.215) * 1.77)
    const motion = v * v * (3 - 2 * v)
    const f = force * (0.77 + 0.39 * Math.sin(a * 4.3))
    points.push({
      id: 'demo:' + n,
      x: (step + 0.5 + bend * motion + 0.026 * Math.sin(a * 19)) / 16,
      y: y - Math.sin(Math.PI * a) * arc - rise * motion,
      force: f,
      size: 0.12 + 0.67 * f,
    })
  }
  return points
}
