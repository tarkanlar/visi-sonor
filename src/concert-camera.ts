// Shot boundaries are frame numbers in the 30 fps scene extract. Each cut
// gets a fresh composition. Only the two long hand sweeps need a follow.
const shots: [
  start: number,
  center: number,
  followFrom?: number,
  followTo?: number,
  endCenter?: number,
][] = [
  [0, 0.632], // Face and mouthpiece
  [103, 0.414], // Keep both ends of the Visi-Sonor as the camera pulls back
  [276, 0.54, 387, 468, 0.622], // Fingers reach for the light
  [481, 0.612], // Two listeners
  [546, 0.46],
  [636, 0.516],
  [710, 0.563, 800, 856, 0.509], // Hand returns to the instrument
  [858, 0.455], // Eclipse
  [1024, 0.484],
  [1162, 0.66], // The fingertips sweep out of the source at frame right
  [1255, 0.457],
  [1329, 0.478],
  [1404, 0.556], // Profile and the top of the instrument
  [1488, 0.496],
  [1592, 0.505], // Close-up of the brass keys
  [1677, 0.493],
  [1737, 0.48],
  [1822, 0.503], // Keep the room's existing pan
  [1966, 0.545], // Closing portrait
]

// Absolute source X in [0, 1]. The caller limits this to the visible window
// for its output aspect ratio. Time starts at frame zero of scene.mp4.
export function concertCenter(t: number): number {
  const frame = Math.max(0, t * 30 + 1e-6)
  let i = 0
  while (i + 1 < shots.length && shots[i + 1][0] <= frame) i++
  const [, center, start, stop, target] = shots[i]
  if (start === undefined || stop === undefined || target === undefined) return center
  const u = Math.max(0, Math.min(1, (frame - start) / (stop - start)))
  return center + (target - center) * u * u * (3 - 2 * u)
}
