// Play an optional local fingering transcription. Seconds from the first
// breath, frequencies in Hz, depth in mm, strength in [0,1]. Contacts land
// on the same C free-pitch lanes the app can play, including intermediate bends.
import { range, unit, note } from '../tuning.ts'
const span = 143 * (1 - 1 / range(0, 3).length)
const center = (hz) => span * (unit((69 + 12 * Math.log2(hz / 440) - 36) / 36) - 0.5)
export const fingerNote = (x) => note(54 + (x * 36) / span)
const ease = (x) => unit(x) ** 2 * (3 - 2 * unit(x))
const mix = (a, b, t) => a + (b - a) * ease(t)
function play(track, t, depth) {
  let k = 0
  while (k + 1 < track.length && track[k + 1][0][0] <= t) k++
  const phrase = track[k]
  const start = phrase[0][0],
    finish = phrase.at(-1)[0]
  let j = 0
  while (j + 1 < phrase.length && phrase[j + 1][0] <= t) j++
  const [a, hz, z, power] = phrase[j]
  const [b, next, endZ, gain] = phrase[j + 1] ?? track[k + 1]?.[0] ?? [finish + 0.7, hz, z - 4, 0]
  const u = (t - a) / (b - a)
  const active = start <= t && t < finish
  const gap = !track[k + 1] || t < start ? 0.84 : b - a
  const arc = t < start ? (start - t) / 0.36 : track[k + 1] ? Math.sin(Math.PI * unit(u)) : u
  const height = active ? 0 : Math.min(16, gap * 35) * ease(arc)
  const pressure = active ? unit(mix(power, gain, u) * (0.82 + 0.34 * depth)) : 0
  return {
    x: mix(center(hz), center(next), u),
    z: mix(z, endZ, u) + 2 * (0.5 - depth),
    age: active ? t - start : -1,
    height,
    pressure,
  }
}

export function concert(t, parts, frames) {
  const i = t * 30
  // Only smooth visual envelopes. Never move the attack/release times.
  const weight = (lane) => {
    let sum = 0
    for (let d = -3; d <= 3; d++)
      sum +=
        frames[Math.round(Math.max(0, Math.min(i + d, frames.length - 1)))][lane] * (4 - Math.abs(d))
    return sum / 16
  }
  const right = play(parts.melody, t, weight(6))
  const thumb = play(parts.middle, t, weight(4))
  const left = play(parts.bass, t, weight(0))
  const hand = { x: left.x + 26, z: left.z + 47, age: -1, height: 18 + left.height * 0.6, pressure: 0 }
  const hint = parts.titles.find(([until]) => t < until)?.[1] ?? 'Let the last note fade'
  return { time: t, fingers: [right, thumb, left, hand], hint }
}
