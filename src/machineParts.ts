import {
  Forge,
  black,
  iron,
  bakelite,
  amber,
  gold,
  brass,
  ivory,
  patina,
  copper,
  cyan,
  slit,
  fire,
  crystal,
  tau,
  type Alloy,
} from './machineForge'

// Each half is assembled outward from the central resonant chamber.
// One bank has conventional studded keys, the other hides a rank of wires.
function register(f: Forge, left: boolean) {
  f.sweep(
    [
      [2.06, 0.55],
      [2.11, 0.704],
      [4.98, 0.704],
      [5.15, 0.61],
    ],
    black,
  )
  const cut = left ? 0.44 : 0.66
  const lit = left ? fire : slit
  for (let i = 0; i < 8; i++) {
    const x = 2.35 + 0.35 * i
    f.drum = left ? 7 - i : 8 + i
    const l = x - 0.162,
      u = x + 0.162
    f.sweep(
      [
        [l, 0.688],
        [l, 0.793],
        [l + 0.018, 0.818],
        [u - 0.018, 0.818],
        [u, 0.793],
        [u, 0.688],
      ],
      patina,
      50,
      cut,
      tau - cut,
    )
    f.sweep(
      [
        [l + 0.03, 0.82],
        [u - 0.03, 0.82],
      ],
      iron,
      50,
      cut,
      tau - cut,
    )
    f.sweep(
      [
        [l + 0.017, 0.819],
        [l + 0.039, 0.826],
        [l + 0.057, 0.819],
      ],
      gold,
      50,
      cut,
      tau - cut,
    )
    f.sweep(
      [
        [u - 0.042, 0.819],
        [u - 0.027, 0.825],
        [u - 0.011, 0.814],
      ],
      brass,
      50,
      cut,
      tau - cut,
    )
    const count = left ? 10 : 9,
      arc = (tau - cut * 2) / count
    for (let k = 0; k < count; k++) {
      const a = cut + (k + 0.5) * arc
      const rare = k === 0 || k === count - 1
      f.key(x, 0.902, a, 0.282, arc - 0.029, 0.084, 0.022, rare ? gold : ivory)
      f.key(x, 0.908, a, 0.195, arc * 0.7, 0.012, 0.01, patina)
      f.key(x, 0.913, a, 0.153, arc * 0.54, 0.009, 0.008, rare || k % 3 === 1 ? black : iron)
      if (rare) {
        f.jewel(x, 0.913, a, 0.056, (i + k) % 4 === 0 ? (left ? cyan : amber) : lit, gold, false, 9)
      } else if ((k + i) % 3 === 1) {
        f.key(x, 0.918, a, 0.082, 0.025, 0.008, 0.003, brass, 1)
      }
    }
    for (const direction of [-1, 1]) {
      f.key(x, 0.899, direction * (cut + 0.004), 0.319, 0.105, 0.212, 0.018, brass, 1)
      f.key(x, 0.904, direction * (cut + 0.005), 0.205, 0.041, 0.013, 0.007, gold, 1)
    }
    // The plectrum reaches into the adjacent rails.
    if (left) {
      f.sweep(
        [
          [l, 0.69],
          [l, 0.77],
          [l + 0.046, 0.796],
          [u - 0.046, 0.796],
          [u, 0.77],
          [u, 0.69],
        ],
        iron,
        10,
        -cut,
        cut,
      )
      f.key(x, 0.845, 0.006, 0.244, 0.696, 0.074, 0.028, brass)
      f.key(x, 0.852, 0.006, 0.181, 0.601, 0.014, 0.011, black)
      f.key(x, 0.859, 0.078, 0.05, 0.345, 0.013, 0.009, lit)
      f.jewel(x, 0.866, -0.169, 0.076, i % 3 === 0 ? cyan : amber, gold)
    }
  }
  f.drum = -1
  if (!left) {
    // A cutaway above the belly exposes a ladder of luminous strings.
    f.sweep(
      [
        [2.08, 0.711],
        [5.11, 0.711],
      ],
      black,
      24,
      -1,
      1,
    )
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.133
      f.string(2.12, 5.07, 0.761, a, 0.019, Math.abs(i) === 4 ? brass : iron)
      if (Math.abs(i) !== 4) f.string(2.12, 5.07, 0.791, a, 0.0085, Math.abs(i) % 2 ? slit : gold)
    }
    f.string(2.06, 5.07, 0.84, -0.015, 0.054, copper)
    f.string(2.06, 5.07, 0.892, -0.015, 0.015, amber)
    for (const x of [2.27, 4.88]) {
      f.sweep(
        [
          [x - 0.046, 0.694],
          [x - 0.046, 0.877],
          [x - 0.02, 0.925],
          [x + 0.02, 0.925],
          [x + 0.046, 0.877],
          [x + 0.046, 0.694],
        ],
        brass,
        18,
        -0.68,
        0.68,
      )
    }
  }
}

function handgrip(f: Forge) {
  // Stepped flanges on the inner face of the chamber cast a concentric dial.
  f.sweep(
    [
      [0.69, 0.866],
      [0.651, 0.853],
      [0.645, 0.796],
      [0.648, 0.775],
      [0.674, 0.75],
      [0.665, 0.65],
      [0.672, 0.649],
      [0.672, 0.52],
      [0.677, 0.5],
      [0.68, 0.16],
    ],
    iron,
  )
  f.sweep(
    [
      [0.65, 0.804],
      [0.64, 0.797],
      [0.638, 0.778],
      [0.648, 0.772],
    ],
    gold,
  )
  f.sweep(
    [
      [0.666, 0.598],
      [0.656, 0.59],
      [0.656, 0.571],
      [0.67, 0.569],
    ],
    slit,
  )
  for (let k = 0; k < 36; k++) {
    const a = (k * tau) / 36
    f.sweep(
      [
        [0.67, 0.74],
        [0.653, 0.733],
        [0.653, 0.695],
        [0.669, 0.677],
      ],
      k % 3 === 0 ? amber : gold,
      2,
      a,
      a + 0.042,
    )
  }
  f.sweep(
    [
      [0.69, 0.193],
      [0.69, 0.871],
      [0.718, 0.918],
      [0.85, 0.968],
      [0.921, 0.929],
      [1.045, 0.756],
      [1.123, 0.72],
      [1.968, 0.72],
      [2.107, 0.869],
      [2.166, 0.838],
      [2.196, 0.64],
    ],
    patina,
  )
  f.bead(0.746, 0.915, 0.098, gold, 0.095)
  f.band(0.848, 0.975, 0.076, black)
  f.bead(0.921, 0.929, 0.092, brass, 0.054)
  f.band(0.843, 0.976, 0.024, slit)
  f.sweep(
    [
      [0.94, 0.899],
      [1.068, 0.817],
      [1.18, 0.742],
    ],
    iron,
  )
  for (let i = 0; i < 6; i++) {
    const x = 1.086 + i * 0.168
    const r = 0.862 - 0.074 * Math.sin(((i + 0.21) * Math.PI) / 5.4)
    f.sweep(
      [
        [x - 0.083, 0.705],
        [x - 0.058, r - 0.015],
        [x - 0.036, r],
        [x + 0.031, r],
        [x + 0.055, r - 0.015],
        [x + 0.083, 0.705],
      ],
      bakelite,
    )
    f.bead(x, r, 0.054, i === 0 || i === 5 ? brass : patina, 0.011)
    for (let k = 0; k < 5; k++) {
      const a = (k / 5 + 0.024 * i) * tau
      f.key(x, r + 0.009, a, 0.051, 0.462, 0.017, 0.008, gold)
    }
  }
  f.bead(2.01, 0.825, 0.099, brass, 0.063)
  f.sweep(
    [
      [2.02, 0.801],
      [2.063, 0.894],
      [2.096, 0.928],
      [2.15, 0.928],
      [2.179, 0.884],
      [2.179, 0.723],
    ],
    brass,
  )
  f.bead(2.16, 0.908, 0.022, gold, 0.028)
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * tau
    f.jewel(0.843, 0.975, a, 0.041, k % 5 === 0 ? cyan : iron, brass, k % 5 !== 0, 8)
    f.key(2.123, 0.932, a, 0.044, 0.142, 0.009, 0.006, black, 1)
  }
  // Flat screw bosses through each leather grip
  for (let k = 0; k < 3; k++) {
    const a = (k * tau) / 3 + 0.1
    f.jewel(1.5, 0.784, a, 0.154, iron, copper)
    f.jewel(1.5, 0.857, a, 0.101, brass, black, true)
  }
}

function cap(f: Forge) {
  f.sweep(
    [
      [4.99, 0.6],
      [4.99, 0.878],
      [5.049, 0.938],
      [5.222, 0.938],
      [5.26, 0.884],
      [5.296, 0.814],
      [5.454, 0.793],
      [5.51, 0.735],
      [5.53, 0.637],
      [5.544, 0.48],
      [5.55, 0],
    ],
    brass,
  )
  f.band(5.139, 0.94, 0.128, iron)
  f.bead(5.053, 0.937, 0.039, gold, 0.025)
  f.bead(5.231, 0.921, 0.037, gold, 0.027)
  for (let i = 0; i < 48; i++) {
    const a = (tau * i) / 48
    f.key(5.14, 0.959, a, 0.123, 0.053, 0.019, 0.008, i % 4 === 0 ? gold : patina, 1)
  }
  f.bead(5.29, 0.829, 0.054, copper, 0.04)
  f.sweep(
    [
      [5.309, 0.823],
      [5.413, 0.812],
      [5.444, 0.788],
    ],
    black,
  )
  f.bead(5.364, 0.82, 0.027, fire, 0.011)
  f.bead(5.436, 0.797, 0.037, gold, 0.02)
  f.sweep(
    [
      [5.475, 0.767],
      [5.568, 0.727],
      [5.591, 0.682],
      [5.59, 0.632],
      [5.545, 0.603],
      [5.548, 0.46],
      [5.599, 0.429],
      [5.627, 0.373],
      [5.618, 0.315],
      [5.56, 0.284],
    ],
    gold,
  )
  f.sweep(
    [
      [5.546, 0.625],
      [5.558, 0.288],
      [5.567, 0.227],
      [5.56, 0],
    ],
    black,
  )
  f.sweep(
    [
      [5.605, 0.677],
      [5.605, 0.645],
    ],
    copper,
  )
  for (let j = 0; j < 28; j++) {
    const a = (tau * j) / 28
    f.sweep(
      [
        [5.558, 0.591],
        [5.577, 0.566],
        [5.572, 0.485],
        [5.559, 0.468],
      ],
      j % 7 === 0 ? amber : brass,
      2,
      a,
      a + 0.126,
    )
  }
  f.sweep(
    [
      [5.627, 0.396],
      [5.641, 0.352],
      [5.632, 0.345],
    ],
    iron,
  )
  f.sweep(
    [
      [5.584, 0.254],
      [5.634, 0.235],
      [5.665, 0.181],
      [5.669, 0.161],
      [5.649, 0.156],
    ],
    patina,
  )
  f.sweep(
    [
      [5.594, 0.237],
      [5.641, 0.2],
      [5.666, 0.135],
      [5.671, 0],
    ],
    slit,
  )
  f.sweep(
    [
      [5.665, 0.136],
      [5.693, 0.073],
      [5.701, 0],
    ],
    cyan,
  )
}

export function spindle(left: boolean) {
  const f = new Forge()
  handgrip(f)
  register(f, left)
  cap(f)
  return f.build()
}

export function reed() {
  const f = new Forge()
  // Curved mouth tube, lip and ridged compression fitting.
  f.pipe(
    [
      [-0.24, 0.176],
      [-0.147, 0.238],
      [-0.102, 0.243],
      [-0.071, 0.256],
      [-0.026, 0.247],
      [0, 0.206],
      [0.083, 0.193],
      [0.13, 0.129],
      [0.16, 0.118],
      [0.66, 0.08],
    ],
    patina,
  )
  f.pipe(
    [
      [-0.063, 0.255],
      [-0.04, 0.259],
      [-0.018, 0.25],
    ],
    gold,
  )
  f.pipe(
    [
      [0.024, 0.214],
      [0.04, 0.224],
      [0.059, 0.219],
      [0.076, 0.197],
    ],
    brass,
  )
  f.pipe(
    [
      [0.104, 0.164],
      [0.127, 0.158],
      [0.154, 0.125],
      [0.179, 0.116],
    ],
    gold,
  )
  f.pipe(
    [
      [0.16, 0.124],
      [0.236, 0.11],
      [0.335, 0.101],
      [0.452, 0.093],
      [0.578, 0.09],
      [0.702, 0.094],
      [0.768, 0.114],
    ],
    iron,
  )
  for (const s of [0.186, 0.218, 0.632, 0.672, 0.717]) {
    const r = s > 0.5 ? 0.103 : 0.123
    f.pipe(
      [
        [s, r - 0.017],
        [s + 0.006, r],
        [s + 0.019, r],
        [s + 0.022, r - 0.012],
      ],
      brass,
    )
  }
  f.pipe(
    [
      [0.716, 0.102],
      [0.751, 0.12],
      [0.809, 0.167],
      [0.874, 0.179],
      [0.91, 0.156],
      [0.929, 0.115],
      [0.918, 0.053],
    ],
    bakelite,
  )
  f.pipe(
    [
      [0.806, 0.165],
      [0.818, 0.172],
      [0.838, 0.179],
      [0.854, 0.18],
    ],
    gold,
  )
  return f.build()
}

export function resonator() {
  const f = new Forge()
  // Long bowed staves surround the open gyroscope.
  for (let k = 0; k < 6; k++) {
    const a = ((k + 0.5) * tau) / 6
    const points: [number, number][] = [
      [-0.782, 0.956],
      [-0.75, 1.008],
      [-0.639, 1.079],
      [-0.38, 1.176],
      [0, 1.222],
      [0.38, 1.176],
      [0.639, 1.079],
      [0.75, 1.008],
      [0.782, 0.956],
    ]
    f.sweep(points, brass, 4, a - 0.075, a + 0.075)
    for (const sign of [-1, 1]) {
      f.sweep(
        points.map(([x, r]) => [x, r - 0.013]),
        gold,
        2,
        a + 0.066 * sign - 0.017,
        a + 0.066 * sign + 0.017,
      )
    }
    f.sweep(
      points.map(([x, r]) => [x, r + 0.013]),
      black,
      2,
      a - 0.038,
      a + 0.038,
    )
    f.sweep(
      points.map(([x, r]) => [x, r + 0.019]),
      gold,
      1,
      a - 0.01,
      a + 0.01,
    )
    for (const sign of [-1, 1]) {
      f.sweep(
        points.map(([x, r]) => [x, r + 0.004]),
        gold,
        1,
        a + 0.051 * sign - 0.012,
        a + 0.051 * sign + 0.012,
      )
      f.arch(
        points.map(([x, r]) => [x, r - 0.026]),
        a + 0.061 * sign,
        0.035,
        brass,
      )
      f.arch(
        points.map(([x, r]) => [x, r - 0.042]),
        a + 0.095 * sign,
        0.011,
        slit,
      )
      f.jewel(0.622 * sign, 1.105, a, 0.048, iron, gold, true)
    }
    f.jewel(0, 1.243, a, 0.079, cyan, brass)
  }
  return f.build()
}

export function gimbal(radius: number, ornate: boolean) {
  const f = new Forge()
  f.sweep(
    [
      [-0.042, radius - 0.062],
      [-0.043, radius - 0.017],
      [-0.027, radius],
      [0.027, radius],
      [0.043, radius - 0.017],
      [0.042, radius - 0.062],
      [0.026, radius - 0.077],
      [-0.026, radius - 0.077],
      [-0.042, radius - 0.062],
    ],
    ornate ? brass : gold,
  )
  f.band(0, radius + 0.001, 0.024, ornate ? black : slit)
  for (let i = 0; i < 36; i++) {
    const a = (tau * i) / 36
    const m: Alloy = i % 3 === 0 ? amber : gold
    if (ornate) f.key(0, radius + 0.007, a, 0.046, 0.025, 0.008, 0.002, m, 1)
    if (i % 9 === 0) f.jewel(0, radius + 0.009, a, 0.067, cyan, brass)
  }
  return f.build()
}

export function globe() {
  const f = new Forge()
  const profile: [number, number][] = []
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36 - 0.5) * Math.PI
    profile.push([Math.sin(a) * 0.415, Math.cos(a) * 0.415])
  }
  f.sweep(profile, crystal)
  return f.build()
}
