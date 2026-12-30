// An original six-bar piece for the trackpad. One beat is 40 sensor
// frames at 60 Hz. Each row is [down, lift, pad lane, pressure, depth,
// optional slide destination]. The left thumb stays off the glass.
import { range, unit } from '../tuning.ts'
const lanes = range(2, 3).length
const center = (lane) => 143 * ((lane + 0.5) / lanes - 0.5)
const smooth = (t) => unit(t) ** 2 * (3 - 2 * unit(t))
const mix = (a, b, t) => a + (b - a) * smooth(t)
const bass = [
  [18, 166, 0, 0.52, -5],
  [178, 324, 3, 0.58, 3],
  [338, 448, 2, 0.6, 1],
  [458, 488, 4, 0.46, -4],
  [498, 642, 1, 0.48, -7],
  [658, 806, 3, 0.57, 0],
  [818, 995, 0, 0.63, -6],
]
const melody = [
  [98, 128, 16, 0.62, -11],
  [138, 168, 18, 0.73, -18],
  [178, 246, 19, 0.72, -17, 18],
  [258, 286, 17, 0.62, -14],
  [298, 326, 15, 0.56, -9],
  [338, 388, 16, 0.67, -12],
  [398, 426, 18, 0.71, -15],
  [438, 486, 20, 0.8, -22],
  [498, 526, 19, 0.69, -17],
  [538, 568, 17, 0.65, -13],
  [578, 628, 15, 0.6, -7],
  [638, 670, 17, 0.64, -11],
  [678, 710, 19, 0.75, -17],
  [718, 748, 18, 0.72, -14],
  [758, 808, 19, 0.76, -18],
  [818, 966, 21, 0.85, -22],
]
const harmony = [
  [238, 323, 10, 0.39, 26],
  [358, 398, 11, 0.42, 27],
  [410, 482, 13, 0.41, 20],
  [518, 568, 12, 0.39, 23],
  [580, 644, 10, 0.36, 32],
  [658, 753, 12, 0.44, 23],
  [765, 978, 11, 0.51, 19],
]

function play(f, phrases, hover) {
  let i = 0
  while (i + 1 < phrases.length && f >= phrases[i + 1][0]) i++
  const [start, end, lane, peak, depth, bend = lane] = phrases[i]
  const [next, , destination, , landing] = phrases[i + 1] ?? [end + 28, 0, bend, 0, depth]
  const down = f >= start && f < end
  const gap = next - end
  const arc = unit((f - end) / gap)
  const travel = f < start || !phrases[i + 1] ? 38 : gap
  const reach = f < start ? unit((start - f) / 22) : !phrases[i + 1] ? arc : Math.sin(Math.PI * arc)
  const height = down ? 0 : Math.min(hover, 0.62 * travel) * smooth(reach)
  const u = unit((f - start) / (end - start))
  const note = mix(lane, bend, (u - 0.36) * 3.7)
  const x = mix(center(note), center(destination), arc)
  const swell = Math.sin(Math.PI * u)
  return {
    x: x + Math.max(0, -67 - x) + 0.26 * Math.sin(f * 0.109) * swell,
    z: mix(depth, landing, arc) - 3 * swell + 1.1 * Math.sin(f * 0.061) * swell,
    height,
    age: down ? (f - start) / 60 : -1,
    pressure: down
      ? peak * (0.73 + 0.27 * swell + 0.048 * Math.sin(f * 0.095) - 0.3 * smooth((u - 0.8) * 5))
      : 0,
  }
}

export function duet(time) {
  const f = Math.round(60 * time)
  const left = play(f, bass, 15)
  const right = play(f, melody, 14)
  const thumb = play(f, harmony, 16)
  return {
    time,
    fingers: [
      right,
      thumb,
      left,
      { x: left.x + 26, z: left.z + 47, height: 18 + left.height * 0.6, age: -1, pressure: 0 },
    ],
    hint:
      f < 96
        ? 'Hold the bass with your left hand'
        : f < 230
          ? 'Play the melody with your right'
          : f < 415
            ? 'Add harmony with your thumb'
            : f < 641
              ? 'Move both hands independently'
              : f < 815
                ? 'Press into the next chord'
                : f < 952
                  ? 'Hold three notes together'
                  : 'Let the chord ring out',
  }
}
