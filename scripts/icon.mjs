// Offline vector artwork. All geometry is in points of a 1024 x 1024 artboard.
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

function render() {
  const canvas = document.createElement('canvas')
  const scale = 2
  canvas.width = canvas.height = 1024 * scale
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  let seed = 5277019
  const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  const { PI, sin, cos, abs, pow } = Math
  function gradient(g, stops) {
    stops.forEach(([t, c]) => g.addColorStop(t, c))
    return g
  }
  function glow(x, y, radius, color, alpha, sy = 1) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(1, sy)
    ctx.globalAlpha = alpha
    ctx.fillStyle = gradient(ctx.createRadialGradient(0, 0, 0, 0, 0, radius), [
      [0, color],
      [0.25, color + 'a0'],
      [0.55, color + '32'],
      [1, color + '00'],
    ])
    ctx.fillRect(-radius, -radius, 2 * radius, 2 * radius)
    ctx.restore()
  }

  // Continuous rounded corners, 824 pt body on the 1024 pt macOS grid.
  const shape = new Path2D()
  const edge = (x) => 512 + Math.sign(x) * 412 * pow(abs(x), 0.425)
  for (let i = 0; i <= 1600; i++) {
    const t = (i * PI) / 800
    shape.lineTo(edge(cos(t)), edge(sin(t)))
  }
  shape.closePath()
  ctx.save()
  ctx.shadowColor = '#03031764'
  ctx.shadowOffsetY = 16 * scale
  ctx.shadowBlur = 27 * scale
  ctx.fill(shape)
  ctx.restore()
  ctx.clip(shape)
  function line(x1, y1, x2, y2, colors) {
    return gradient(
      ctx.createLinearGradient(x1, y1, x2, y2),
      colors.map((c, i) => [i / (colors.length - 1), c]),
    )
  }
  function ellipse(x, y, rx, ry, c, stroke = 0, angle = 0) {
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, angle, 0, PI * 2)
    if (stroke) {
      ctx.strokeStyle = c
      ctx.lineWidth = stroke
      ctx.stroke()
    } else {
      ctx.fillStyle = c
      ctx.fill()
    }
  }
  function disk(x, y, r, c) {
    ellipse(x, y, r, r, c)
  }
  const plus = () => (ctx.globalCompositeOperation = 'lighter')
  const normal = () => (ctx.globalCompositeOperation = 'source-over')
  function flare(x, y, k, color) {
    ctx.save()
    plus()
    glow(x, y, 115 * k, color, 0.6)
    glow(x, y, 177 * k, color, 0.9, 0.017)
    glow(x, y, 95 * k, color, 0.66, 0.09)
    glow(x, y, 16 * k, color, 1)
    glow(x, y, 5 * k, color, 0.6, 9)
    ctx.restore()
  }
  ctx.fillStyle = line(300, 90, 620, 950, ['#10202a', '#04212b', '#010a10', '#020d10'])
  ctx.fill(shape)
  plus()
  glow(756, 430, 352, '#0ea998', 0.34)
  glow(203, 603, 308, '#119bac', 0.32)
  glow(515, 456, 470, '#ff2412', 0.36)
  glow(515, 427, 363, '#ff3500', 0.27)
  for (let i = 0; i < 580; i++) {
    const x = 100 + 824 * rand(),
      y = 100 + 824 * rand(),
      k = pow(rand(), 8)
    glow(x, y, k * 4 + 0.85, rand() < 0.68 ? '#ffcca3' : '#acfffd', 0.12 + 0.64 * rand())
  }
  // Concentric incandescent corona and the shadow of a planet.
  ctx.save()
  ctx.translate(512, 477)
  for (let i = 0; i < 180; i++) {
    const r = 254 + pow(rand(), 3) * 50
    ellipse(0, 0, r, r, '#ff582005', 10)
  }
  normal()
  disk(
    0,
    0,
    255,
    gradient(ctx.createRadialGradient(-20, 122, 28, 0, 0, 258), [
      [0, '#5a0714'],
      [0.5, '#af1421'],
      [0.87, '#fa3823'],
      [1, '#ff8a4f'],
    ]),
  )
  plus()
  for (let i = 0; i < 2000; i++) {
    const a = rand() * PI * 2
    const r = 256 + pow(rand(), 4) * 24
    const x = r * cos(a),
      y = r * sin(a)
    glow(x, y, 1.5 + pow(rand(), 3) * 10, '#ff4525', 0.1 + rand() * 0.45)
  }
  ellipse(0, 0, 259, 259, '#ff8737ad', 2.9)
  glow(0, -205, 234, '#f92607', 0.85, 0.62)
  normal()
  disk(
    0,
    44,
    229,
    gradient(ctx.createRadialGradient(14, 50, 0, 10, 52, 238), [
      [0, '#100f18'],
      [0.68, '#310f18'],
      [0.91, '#6b1621'],
      [1, '#ad1722'],
    ]),
  )
  plus()
  glow(-35, -185, 158, '#ff3c00', 0.51, 0.65)
  ellipse(0, 0, 271, 271, '#ff70477d', 1.3)
  ellipse(0, 0, 289, 289, '#ee806044', 1.25)
  for (let j = 0; j < 24; j++) {
    const t = (j * PI) / 12
    disk(289 * cos(t), 289 * sin(t), j % 3 === 0 ? 3.5 : 1.25, '#ffac73d0')
  }
  flare(138, -218, 0.69, '#ff6530')
  ctx.restore()
  // Glassy luminous filaments revolve in tilted orbits.
  function strands(front) {
    ctx.save()
    ctx.translate(512, 534)
    ctx.rotate(-0.35)
    const color = line(-385, 0, 385, 0, [
      '#72faff',
      '#1ec8bc',
      '#fbc36a',
      '#ffe8ad',
      '#40efe0',
      '#08aac8',
    ])
    for (let i = 0; i < 245; i++) {
      const t = i / 244,
        n = sin(t * 2 * PI),
        m = cos(t * 2 * PI)
      ctx.globalAlpha = 0.018 + pow(abs(m), 13) * 0.136
      ctx.strokeStyle = color
      ctx.lineWidth = 0.6 + rand() * 1.7
      ctx.beginPath()
      const rx = 410 + 17 * n + pow(rand(), 9) * 40
      const ry = 124 + 56 * m + 12 * rand()
      for (let j = 0; j <= 260; j++) {
        const a = (front ? 0 : PI) + (j / 260) * PI
        const x = rx * cos(a),
          y = ry * sin(a) + 42 * sin(a * 3 + 1.6 * n) + 0.068 * x
        ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
    for (let i = 0; i < 160; i++) {
      const a = (front ? 0 : PI) + rand() * PI
      const x = (410 + rand() * 51) * cos(a),
        y = (121 + rand() * 70) * sin(a) + 42 * sin(a * 3 + 1.6 * rand()) + 0.068 * x
      ctx.globalAlpha = 0.5 + 0.5 * rand()
      glow(x, y, 0.7 + 7 * pow(rand(), 3), abs(x) > 240 ? '#7ffffc' : '#ffe691', 1)
    }
    ctx.restore()
  }
  strands(false)
  ctx.save()
  ctx.translate(512, 536)
  ctx.rotate(-0.192)
  normal()
  ctx.shadowColor = '#020712e0'
  ctx.shadowBlur = 24 * scale
  ctx.shadowOffsetY = 32 * scale
  ctx.fillStyle = '#051722'
  ctx.fillRect(-275, -64, 550, 134)
  ctx.shadowColor = 'transparent'
  const metal = ['#ffb77e', '#aff2e5', '#ffe4ad', '#bc6323', '#542917', '#9c6739', '#ecbc67', '#423731']
  const brass = [
    '#fff0bd',
    '#d27a42',
    '#fffbc9',
    '#a96d32',
    '#713724',
    '#34191a',
    '#d18141',
    '#ffcc7b',
    '#79361c',
  ]
  const steel = ['#f9bc7d', '#897b6f', '#47666d', '#203441', '#031323', '#030912', '#13353d', '#319989']
  const ivory = ['#ffd099', '#fff3c8', '#fff7dd', '#e6a657', '#a66538', '#79532b', '#604328', '#2b2724']
  const blue = ['#bcffef', '#70fde5', '#0a93a7', '#003742', '#020c19', '#007d90', '#5ffff7']
  function cylinder(start, end, r, colors = metal) {
    const e = 0.235 * r
    const c = line(0, -r, 0, r, colors)
    ctx.beginPath()
    ctx.ellipse(end, 0, e, r, 0, -PI * 0.5, PI * 0.5)
    ctx.ellipse(start, 0, e, r, 0, PI * 0.5, PI * 1.5)
    ctx.closePath()
    ctx.fillStyle = c
    ctx.fill()
    ctx.lineWidth = 1.6
    ctx.strokeStyle = '#361e1b'
    ctx.stroke()
    ellipse(
      start,
      0,
      e,
      r,
      line(0, -r, e * 0.3, r, [colors.at(-1), colors.at(-3), colors.at(-4), colors[2]]),
    )
    ellipse(start, 0, e, r, '#ffe4ad8c', 1.7)
  }
  function collar(x, w, r) {
    cylinder(x, x + w, r, brass)
    cylinder(x + w * 0.76, x + w * 0.9, r + 2, ivory)
    cylinder(x + 1, x + w * 0.25, r + 2, metal)
    ellipse(x + 1, 0, r * 0.195, r * 0.84, '#322013', 2.5)
    ellipse(x + 1, 0, r * 0.18, r * 0.8, '#f1be66', 1.1)
  }
  function key(x, y, w, h, c) {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, Math.min(4, h * 0.3))
    ctx.fillStyle = c
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = '#33160c'
    ctx.stroke()
  }
  cylinder(319, 330, 49, steel)
  collar(290, 29, 78)
  cylinder(279, 292, 79, steel)
  cylinder(273, 285, 76, blue)
  cylinder(-301, 280, 70, steel)
  function roll(x) {
    cylinder(x, x + 147, 73, steel)
    for (let j = 5; j >= 0; j--) {
      const a = x + j * 25
      cylinder(a, a + 21, 76, brass)
      for (let i = 0; i < 6; i++) {
        const t = ((i + 0.5) / 6) * PI - PI * 0.5
        const h = 37 * cos(t)
        const y = 70 * sin(t)
        const isLit = (j === 4 || j === 1) && i === 3
        const c = isLit
          ? ['#fffde5', '#fbca69', '#da8b21']
          : i < 2
            ? ['#fffdea', '#f0cd87', '#c08d48']
            : i === 2
              ? ['#ffe9ac', '#c6965a', '#936337']
              : ['#52251b', '#21131a', '#966930']
        const l = a + 16 * cos(t)
        key(l, y - h / 2, 20, h - 2, line(l, y - h / 2, l + 2, y + h / 2, c))
        if (i === 2 || i === 3) {
          const pearl = isLit ? '#ffffd4' : i === 3 ? '#4eeedb' : '#56321a'
          disk(l + 10, y - 2, 4.9, pearl)
          if (i === 3) {
            plus()
            glow(l + 10, y - 2, isLit ? 34 : 15, pearl, 0.55)
            normal()
          }
        }
      }
    }
  }
  roll(123)
  collar(103, 20, 83)
  cylinder(82, 104, 72, steel)
  cylinder(89, 94, 74, blue)
  for (let i = 3; i >= 0; i--) cylinder(36 + 12 * i, 45 + 12 * i, 74, brass)
  cylinder(-123, 41, 64, steel)
  for (let i = 3; i >= 0; i--) cylinder(-80 + 12 * i, -69 + 12 * i, 76, brass)
  cylinder(-94, -87, 75, blue)
  collar(-125, 21, 83)
  roll(-267)
  cylinder(-277, -267, 80, blue)
  collar(-302, 24, 83)
  cylinder(-311, -302, 69, steel)
  cylinder(-321, -311, 53, brass)
  cylinder(-326, -321, 42, steel)
  cylinder(-332, -326, 21, blue)
  plus()
  for (const x of [-183, 208]) {
    glow(x, -45, 104, '#ffdea5', 0.57, 0.16)
    glow(x, -32, 80, '#fff6bd', 0.14, 0.5)
    glow(x, 61, 125, '#459981', 0.26, 0.19)
  }
  normal()
  // Nested brass gimbals hold a suspended lens.
  ctx.translate(-9, 0)
  const frame = line(-38, -131, 26, 92, [
    '#ffae67',
    '#ffeba0',
    '#b97439',
    '#fff0b1',
    '#cc752d',
    '#351a0e',
    '#e9b766',
  ])
  disk(0, 0, 107, '#291b11')
  disk(0, 0, 104, frame)
  disk(0, 0, 96, '#082124')
  ellipse(0, 0, 100, 100, '#4e2c15a0', 1.2)
  ellipse(0, 0, 104, 104, '#ffe5ae', 1.25)
  ellipse(0, 0, 89, 89, frame, 5)
  for (let i = 0; i < 60; i++) {
    const a = (i * PI) / 30
    const r = i % 5 === 0 ? 79 : 83
    disk(r * cos(a), r * sin(a), i % 5 === 0 ? 3.4 : 1.4, '#ffe2a0')
  }
  disk(
    0,
    0,
    73,
    gradient(ctx.createRadialGradient(5, 26, 8, 0, 0, 73), [
      [0, '#0fd0b4'],
      [0.47, '#047780'],
      [0.78, '#042134'],
      [1, '#066368'],
    ]),
  )
  for (const a of [-0.56, 0.56]) ellipse(0, 0, 37, 87, frame, 6, a)
  ellipse(0, 0, 81, 32, frame, 6, -0.25)
  plus()
  glow(0, 0, 122, '#15dfc9', 0.52)
  glow(0, 0, 70, '#38faff', 0.51)
  glow(0, 0, 46, '#eaffc5', 0.83)
  flare(0, 0, 1, '#5fffee')
  flare(0, 0, 0.72, '#ffeac4')
  flare(-282, -54, 0.54, '#f5b953')
  flare(244, -54, 0.38, '#ffe699')
  flare(-326, 1, 0.46, '#3ffaea')
  ctx.restore()
  plus()
  strands(true)
  glow(193, 704, 144, '#0ac6cd', 0.4)
  glow(799, 567, 110, '#08e4cc', 0.24)
  normal()
  ctx.lineWidth = 5
  ctx.strokeStyle = line(0, 100, 0, 924, ['#ecfffa70', '#9ef4ee20', '#e4d1ff12', '#e4ffff26'])
  ctx.stroke(shape)
  const out = document.createElement('canvas')
  out.width = out.height = 1024
  const g = out.getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(canvas, 0, 0, 1024, 1024)
  return out.toDataURL().split(',')[1]
}

const assets = fileURLToPath(new URL('../assets/', import.meta.url))
await mkdir(assets, { recursive: true })
const browser = await chromium.launch({ args: ['--disable-webgl', '--mute-audio'] })
try {
  const page = await browser.newPage()
  await writeFile(join(assets, 'Visi-Sonor.png'), Buffer.from(await page.evaluate(render), 'base64'))
} finally {
  await browser.close()
}
const temp = await mkdtemp(join(tmpdir(), 'sonor-icon-'))
try {
  const folder = join(temp, 'Visi-Sonor.iconset')
  await mkdir(folder)
  for (const size of [16, 32, 128, 256, 512]) {
    for (const ratio of [1, 2]) {
      const n = String(size * ratio)
      const name = 'icon_' + size + 'x' + size + (ratio === 2 ? '@2x' : '') + '.png'
      execFileSync('sips', ['-z', n, n, join(assets, 'Visi-Sonor.png'), '--out', join(folder, name)])
    }
  }
  execFileSync('iconutil', ['-c', 'icns', folder, '-o', join(assets, 'Visi-Sonor.icns')])
} finally {
  await rm(temp, { recursive: true, force: true })
}
