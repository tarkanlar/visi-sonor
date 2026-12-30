import './pumpit.css'

export function pumpitLink(arrow: string) {
  const art =
    import.meta.env.VITE_HOSTED === '1'
      ? import.meta.glob<string>('../local/brand/pumpit-*.svg', {
          eager: true,
          query: '?inline',
          import: 'default',
        })
      : undefined
  const emblem = art?.['../local/brand/pumpit-motion.svg']
  const logo = art?.['../local/brand/pumpit-lockup.svg']
  const brand =
    emblem && logo
      ? `<img class="emblem" src="${emblem}" alt="" draggable="false">
       <span class="wordmark"><img src="${logo}" alt="Pumpit.app" draggable="false"></span>`
      : '<strong>pumpit.app</strong>'
  return `<div id="pumpit">
    <canvas aria-hidden="true"></canvas>
    <a href="https://pumpit.app/" target="_blank" rel="noopener noreferrer" aria-label="Visit pumpit.app (opens in a new tab)">${brand}${arrow}</a>
  </div>`
}

// Draw both sets of strings from the same analyser as the instrument.
export function createBannerRenderer() {
  const canvas = document.querySelector<HTMLCanvasElement>('#pumpit canvas')
  const link = document.querySelector('#pumpit a')
  const ctx = canvas?.getContext('2d')
  if (!ctx || !canvas || !link) return
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  let w = 0,
    h = 0,
    gap = 0,
    last = -Infinity,
    energy = 0
  const observe = new ResizeObserver(() => {
    const scale = Math.min(2, devicePixelRatio)
    w = canvas.clientWidth / 2
    h = canvas.clientHeight / 2
    gap = link.clientWidth / 2 + Math.min(w * 0.07, 22)
    canvas.width = Math.round(2 * w * scale)
    canvas.height = Math.round(2 * h * scale)
    ctx.setTransform(scale, 0, 0, scale, w * scale, h * scale)
    last = -Infinity
  })
  observe.observe(canvas)
  observe.observe(link)
  still.onchange = () => {
    last = -Infinity
  }
  return (now: number, volume: number) => {
    if (now - last < 32 || (still.matches && last > -Infinity)) return
    last = now
    const t = still.matches ? 0 : now * 0.00065
    energy = still.matches ? 0 : Math.max(volume, energy * 0.88)
    ctx.clearRect(-w, -h, w * 2, h * 2)
    const span = w - gap
    if (span < 1) return
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.scale(side, 1)
      ctx.translate(gap, 0)
      const ink = ctx.createLinearGradient(0, 0, span, 0)
      ink.addColorStop(0, '#ffdd95')
      ink.addColorStop(0.28, side < 0 ? '#e79f63' : '#73ecde')
      ink.addColorStop(0.7, side < 0 ? '#5be0d9' : '#edac6b')
      ink.addColorStop(1, '#8ac7bd00')
      ctx.strokeStyle = ink
      ctx.fillStyle = ink
      const cycles = Math.min(17, 4 + span * 0.015)
      for (let i = -5; i <= 5; i++) {
        ctx.beginPath()
        ctx.moveTo(0, 0)
        for (let x = 0; x <= span; x += 4) {
          const u = x / span
          const y =
            h *
            Math.sin(u * Math.PI) *
            ((0.23 + energy * 0.37) * Math.sin(u * cycles - t + side + i * 0.19) +
              i * 0.052 * Math.sin(u * 10 + t * 0.64))
          ctx.lineTo(x, y)
        }
        ctx.globalAlpha = (i === 0 ? 0.78 : 0.32) + energy * 0.18
        ctx.lineWidth = i === 0 ? 1 : 0.6
        ctx.stroke()
      }
      // Fine sparks along the strings, anchored by a four-pointed star.
      for (let i = 1; i < span / 8; i++) {
        const x = (i * 37.73 + t * 10) % span
        const y = Math.sin(i * 41 + t * 0.7) * h * 0.73 * Math.sin((Math.PI * x) / span)
        ctx.globalAlpha = 0.48 + 0.4 * Math.sin(i * 17 + t * 2)
        ctx.beginPath()
        ctx.arc(x, y, (i % 7 ? 0.7 : 1.3) + energy * 0.6, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      ctx.fillStyle = '#ffecba'
      ctx.shadowColor = '#ffae4f'
      ctx.shadowBlur = 10 + energy * 18
      ctx.scale(1 + energy * 0.65, 1 + energy * 0.65)
      ctx.beginPath()
      ctx.moveTo(0, -6)
      for (let i = 0; i < 4; i++) {
        ctx.quadraticCurveTo(0.5, -0.5, 6, 0)
        ctx.rotate(Math.PI / 2)
      }
      ctx.fill()
      ctx.restore()
    }
  }
}
