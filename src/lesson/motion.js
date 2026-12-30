// A silent fingering illustration of the supplied opening, in millimetres.
// Zone centers use the same normalized D Dorian surface as the playable app.
import { range, unit } from '../tuning.ts'
const layout = range(2, 3)
const smooth = (t) => unit(t) ** 2 * (3 - 2 * unit(t))
const slide = (a, b, x) => smooth((x - a) / (b - a))
const interp = (a, b, t) => a + (b - a) * t
const xAt = (n) => 143 * ((n + 0.5) / layout.length - 0.5)
const approach = (f, points) => {
  let i = 0
  while (i < points.length - 1 && f >= points[i + 1][0]) i++
  const [a, x] = points[i]
  const [b, y] = points[i + 1] ?? points[i]
  return a === b ? x : interp(x, y, slide(a, b, f))
}
export function gesture(t, frames) {
  const f = t * 30
  const mix = (i) => {
    const idx = Math.min(frames.length - 1, Math.max(0, Math.round(f)))
    let n = 0
    for (let j = -2; j <= 2; j++)
      n += (frames[Math.min(frames.length - 1, Math.max(0, idx + j))][i] * (3 - Math.abs(j))) / 9
    return n
  }
  const level = mix(0),
    accent = mix(1)
  const bend = slide(16, 26, f),
    fan = slide(145, 156, f) - slide(172, 183, f)
  const returnSlide = slide(224, 235, f)
  const leave = slide(366, 387, f),
    end = slide(398, 414, f)
  const reach = slide(0, 10, f)
  const indexForce = unit(0.055 + mix(6) * 0.58 + level * 0.27 + accent * 0.29)
  const bassForce = unit(0.06 + mix(4) * 0.7 + level * 0.21)
  const active = f >= 10 && f < 366
  const low = f >= 52 && f < 398
  const x = xAt(14 + 3 * bend - 2 * returnSlide) + 0.62 * Math.sin(2.4 * t) + 0.23 * Math.sin(t * 7.1)
  const z = approach(f, [
    [0, 3],
    [10, -5],
    [26, -10],
    [52, -13],
    [96, -26],
    [120, -22],
    [143, -17],
    [158, -16],
    [201, -24],
    [230, -18],
    [250, -23],
    [309, -11],
    [366, -2],
    [393, -7],
    [414, 2],
  ])
  const index = {
    x: x + 12 * (1 - reach) + leave * 6 + end * 8,
    z: z + 0.75 * Math.sin(t * 2.1),
    height: 18 * (1 - reach) + leave * 18 + end * 10,
    pressure: active ? indexForce : 0,
    age: active ? t - 10 / 30 : -1,
  }
  const thumb = {
    x: xAt(10 - 4 * fan) + 1.22 * Math.sin(t * 1.15) - 9 * (1 - slide(0, 29, f)) + end * 10,
    z: approach(f, [
      [0, 38],
      [25, 34],
      [52, 26],
      [118, 18],
      [141, 25],
      [157, 29],
      [190, 19],
      [232, 20],
      [258, 18],
      [313, 27],
      [366, 34],
      [396, 30],
      [414, 34],
    ]),
    height: 14 * (1 - slide(36, 52, f)) + 12 * (1 - reach) + end * 24,
    pressure: low ? bassForce : 0,
    age: low ? t - 52 / 30 : -1,
  }
  let hint =
    f < 49
      ? 'Slide to bend the note'
      : f < 98
        ? 'Hold a second note'
        : f < 144
          ? 'Press to swell'
          : f < 207
            ? 'Spread for harmony'
            : f < 266
              ? 'Glide to a lower note'
              : f < 353
                ? 'Slide down to soften'
                : 'Lift to release'
  return { time: t, fingers: [index, thumb], hint }
}

// Seconds from the start of the hands-on section. These motions are sent
// directly to the app's trackpad input, including the changes in pressure.
export function practice(time) {
  const f = Math.round(time * 60)
  const contact = (start, end) => (f >= start && f < end ? (f - start) / 60 : -1)
  const windows = [
    [32, 81],
    [124, 174],
    [218, 389],
    [427, 583],
    [624, 976],
  ]
  const age = Math.max(...windows.map(([start, end]) => contact(start, end)))
  const bassAge = contact(696, 997)
  const height = Math.min(
    ...windows.map(([start, end]) => 15 * (1 - slide(start - 24, start, f) + slide(end, end + 17, f))),
  )
  const x = xAt(
    approach(f, [
      [0, 15],
      [32, 14],
      [81, 14],
      [124, 11],
      [174, 11],
      [218, 10],
      [256, 10],
      [320, 16],
      [389, 16],
      [434, 14],
      [583, 14],
      [624, 17],
      [976, 17],
      [1038, 18],
    ]),
  )
  const z = approach(f, [
    [0, 3],
    [32, -8],
    [81, -8],
    [124, -15],
    [174, -15],
    [221, -7],
    [255, -7],
    [316, -18],
    [389, -18],
    [427, -14],
    [583, -14],
    [624, -12],
    [694, -12],
    [792, -6],
    [887, -27],
    [952, -9],
    [1030, -12],
  ])
  const pressure = approach(f, [
    [0, 0.39],
    [32, 0.48],
    [42, 0.64],
    [81, 0.48],
    [124, 0.64],
    [174, 0.55],
    [218, 0.46],
    [320, 0.7],
    [389, 0.54],
    [427, 0.16],
    [461, 0.16],
    [524, 0.94],
    [544, 0.94],
    [583, 0.26],
    [624, 0.5],
    [676, 0.61],
    [710, 0.47],
    [773, 0.56],
    [890, 0.81],
    [960, 0.58],
    [976, 0.28],
  ])
  const thumbX = interp(x - 45, xAt(10), slide(600, 694, f))
  const thumbZ = interp(
    z + 39,
    approach(f, [
      [695, 25],
      [792, 20],
      [887, 33],
      [952, 20],
      [1038, 26],
    ]),
    slide(600, 694, f),
  )
  return {
    time,
    fingers: [
      { x, z, height, age, pressure: age < 0 ? 0 : pressure },
      {
        x: thumbX,
        z: thumbZ,
        age: bassAge,
        height:
          15 * (1 - slide(663, 696, f)) +
          height * 0.63 * (1 - slide(578, 620, f)) +
          23 * slide(997, 1040, f),
        pressure:
          bassAge < 0
            ? 0
            : approach(f, [
                [696, 0.55],
                [753, 0.67],
                [805, 0.48],
                [889, 0.69],
                [969, 0.59],
                [997, 0.22],
              ]),
      },
    ],
    hint:
      f < 196
        ? 'Touch without clicking'
        : f < 407
          ? 'Slide to change pitch'
          : f < 604
            ? 'Press harder to swell'
            : f < 800
              ? 'Add a second voice'
              : f < 971
                ? 'Twist to shape the tone'
                : 'Lift to let it ring',
  }
}
