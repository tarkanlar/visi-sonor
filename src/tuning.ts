export const scales = [
  { name: 'Minor pentatonic', steps: [0, 3, 5, 7, 10] },
  { name: 'Major pentatonic', steps: [0, 2, 4, 7, 9] },
  { name: 'Hirajoshi', steps: [0, 2, 3, 7, 8] },
  { name: 'Dorian', steps: [0, 2, 3, 5, 7, 9, 10] },
  { name: 'Lydian', steps: [0, 2, 4, 6, 7, 9, 11] },
  { name: 'Whole tone', steps: [0, 2, 4, 6, 8, 10] },
]
export const pitches = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']
export const note = (midi: number) =>
  pitches[Math.round(midi) % 12] + (Math.floor(Math.round(midi) / 12) - 1)
export const range = (root: number, scale: number) => {
  const steps = scales[scale].steps
  return Array.from(
    { length: steps.length * 3 + 1 },
    (_, i) => 36 + root + steps[i % steps.length] + Math.floor(i / steps.length) * 12,
  )
}
export const unit = (n: number) => Math.min(1, Math.max(0, n))
export function pitch(x: number, keys: number[], magnet: boolean) {
  const span = keys.length - 1
  const p = Math.max(0, Math.min(span, x * keys.length - 0.5))
  const low = Math.min(span - 1, Math.floor(p))
  const blend = unit((p - low - 0.245) / 0.51)
  return magnet
    ? keys[low] + (keys[low + 1] - keys[low]) * blend * blend * (3 - 2 * blend)
    : keys[0] + ((keys[span] - keys[0]) * p) / span
}
