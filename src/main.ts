import './style.css'
import { Rotation } from './rotation'
import { Field, type Star } from './field'
import { VelaSound, type Voice } from './sound'
import { Orbit, type Point } from './orbit'
import { $, makeUI, qualities, titles, icons } from './ui'
import { scales, pitches, note, range, unit, pitch } from './tuning'
import { gestures, duration } from './demo'
import { Recital, hasSolo, hasScene, hasConcert, playConcert } from './recital'
import { createLesson, duet, practice, type HandPlayer, type Motion } from './lesson/index.js'
import { Strummer } from './strings'
import { createBannerRenderer } from './pumpit'

type Channel = { postMessage: (active: boolean) => void }
declare global {
  interface Window {
    webkit?: { messageHandlers?: { trackpad?: Channel; fullscreen?: Channel; pluck?: Channel } }
    velaMode?: (active: boolean, sensor?: boolean) => void
    velaContacts?: (batch: Point[]) => void
    velaFullscreen?: (active: boolean) => void
  }
}
const host = location.protocol === 'file:' ? window.webkit?.messageHandlers : undefined
const native = !!host?.trackpad
const body = document.body
body.classList.toggle('native', native)
const sound = new VelaSound()
makeUI(native, sound.hasOriginal)
const drawBanner = createBannerRenderer()
const canvas = $<HTMLCanvasElement>('#surface')
const haptics = document.querySelector<HTMLInputElement>('#haptics')
const dial = new Rotation()
const options = { twist: 0, tone: sound.hasOriginal ? 3 : 0, space: 0.55, volume: 0.7, spread: 0 }
sound.configure(options)
const colors = ['#96f3dd', '#ffbf76', '#86b9ff']
let root = 2,
  scale = 0,
  magnet = true
let keys = range(root, scale),
  ticks: HTMLElement[] = []
let armed = false,
  pedal = false,
  demoAt: number | null = null,
  sensor = false
let toastID = 0
let field: Field | undefined
let recent = 0
type Finger = Voice & {
  born: number
  last: number
  tag: HTMLElement
  hold: boolean
  anchor: number
  pick: Strummer
}
const hands = new Map<string, Finger>()
let plucks = 0
body.dataset.plucks = '0'
body.dataset.voices = '0'
body.dataset.armed = 'false'
const orbit = new Orbit((point) => contact(point, performance.now()))
const demoIds = new Set<string>()
const panels = $('#panel')
const help = $<HTMLDialogElement>('#guide')
const macInfo = document.querySelector<HTMLDialogElement>('#mac-info')
const progress = $('#progress div')
const prompt = $('#prompt')
const choices = [...document.querySelectorAll<HTMLButtonElement>('.material')]
const rootButtons = [...document.querySelectorAll<HTMLButtonElement>('#keys button')]
function toast(text: string) {
  const msg = $('#snack')
  msg.textContent = text
  msg.hidden = !text
  clearTimeout(toastID)
  toastID = window.setTimeout(() => (msg.hidden = true), 2150)
}
const film = $<HTMLVideoElement>('#cinema')
const scene = $<HTMLButtonElement>('#scene')
const hasFilm = !!film.dataset.source
const recital = new Recital()
const handToggle = $<HTMLButtonElement>('#show-hand')
let hand: HandPlayer | undefined
let showHand = true
let lesson: { play: typeof practice; root: number; scale: number; magnet: boolean } | undefined
const guidePanel = $('#demonstration')
const instruction = $('#instruction')
let lastMotion: Motion | undefined
function showMotion(motion?: Motion) {
  const active = !!motion && !!hand
  if (guidePanel.hidden === active) {
    guidePanel.hidden = !active
    body.classList.toggle('fingering', active)
    handToggle.setAttribute('aria-pressed', String(active))
  }
  if (active && motion) {
    if (instruction.textContent !== motion.hint) instruction.textContent = motion.hint
    if (motion.time !== lastMotion?.time) hand!.draw(motion)
  }
  lastMotion = motion
}
handToggle.onclick = () => {
  showHand = !(recital.split && showHand)
  if (showHand && !recital.split) switchView(false, true)
}
function setTuning(tuning: { root: number; scale: number; magnet: boolean }) {
  root = tuning.root
  scale = tuning.scale
  magnet = tuning.magnet
  select.value = String(scale)
  snap.checked = magnet
  select.disabled = !magnet
  retune()
}
if (hasSolo) {
  $('#solo-tip').hidden = false
  $('#scene-tip').hidden = !hasScene
  $('#demo').title =
    'Opening solo (Enter)' +
    (hasScene ? ' · Full scene (Shift + Enter)' : '') +
    ' · Play the synth study (Option + click)'
} else {
  $('#solo-tip').hidden = false
  $('#solo-tip dt').textContent = 'Synth study'
  $('#demo').title = 'Synth study (Enter)'
}
let cinema = false
function switchView(active: boolean, split = false) {
  if (!hasFilm && !recital.active) return
  cinema = active
  body.classList.toggle('cinema', cinema)
  film.hidden = !cinema || recital.active
  scene.setAttribute('aria-pressed', String(cinema))
  scene.title = cinema ? 'Show the 3D instrument (M)' : 'Play with Magnifico (M)'
  scene.setAttribute('aria-label', scene.title)
  $('#scene span').textContent = cinema ? 'Instrument' : 'Magnifico'
  if (recital.active) {
    film.pause()
    recital.view(cinema, split)
    for (const f of hands.values()) updateTag(f)
  } else if (cinema) {
    if (!film.src) film.src = film.dataset.source!
    if (demoAt !== null) film.currentTime = Math.max(0, performance.now() - demoAt) / 1000
    void film.play().catch((error) => {
      if (error.name === 'AbortError' || !cinema) return
      switchView(false)
      toast('Film unavailable. The instrument is ready to play.')
    })
  } else film.pause()
}
scene.onclick = () => {
  if (!lesson) switchView(!cinema)
}
$('#split').onclick = () => {
  if (recital.active) switchView(false, !recital.split)
}
if (hasFilm) {
  scene.hidden = false
  $('#film-tip').hidden = false
  film.muted = true
}
function unlock() {
  void sound.unlock().catch(() => toast('Sound is paused. Tap the field to resume.'))
}
function end(id: string) {
  const f = hands.get(id)
  if (!f) return
  hands.delete(id)
  sound.end(id)
  f.tag.style.opacity = '0'
  window.setTimeout(() => f.tag.remove(), 255)
  body.dataset.voices = String(hands.size)
}
function updateTag(f: Finger) {
  const label = note(f.midi)
  if (f.tag.textContent !== label) f.tag.textContent = label
  const top = Math.max(
    18,
    Math.min(innerHeight - 18, canvas.offsetTop + f.y * canvas.clientHeight + (f.y > 0.31 ? -48 : 47)),
  )
  f.tag.style.top = top + 'px'
  f.tag.style.left =
    Math.max(27, Math.min(innerWidth - 27, canvas.offsetLeft + f.x * canvas.clientWidth)) + 'px'
}
function nearest(x: number) {
  return keys[Math.min(keys.length - 1, Math.floor(x * keys.length))]
}
function tune(f: Finger) {
  // A pressure change alone should never bend the pitch of a fresh note.
  const anchor = nearest(f.anchor)
  const move = magnet ? unit((Math.abs(f.x - f.anchor) * keys.length - 0.036) / 0.24) : 1
  f.midi = anchor + (pitch(f.x, keys, magnet) - anchor) * move
  updateTag(f)
}
function strum(f: Finger, point: Point, now: number) {
  if (hands.size < 3 || hands.size >= 12) return
  let a: Finger | undefined
  for (const [id, b] of hands) {
    if (b === f) break
    if (a) {
      const hit = f.pick.cross(a, b, f, point, now, now - f.last)
      if (hit) {
        const { x, y, u, speed } = hit
        const key = 'pluck:' + ++plucks
        body.dataset.plucks = String(plucks)
        const midi = (magnet ? nearest(x) : pitch(x, keys, false)) + 12
        const force = 0.39 + speed * 0.56
        sound.start(key, { x, y: y * 0.27, midi, force, size: 0.21, speed })
        sound.end(key)
        field?.pluck(id, u, x, y, force)
        if (armed && point.id.startsWith('pad:') && haptics?.checked) host?.pluck?.postMessage(true)
      }
    }
    a = b
  }
}
function contact(p: Point, now = performance.now()) {
  const { id, phase } = p
  const prior = hands.get(id)
  const live = !id.startsWith('orbit:') && !id.startsWith('demo:')
  if (phase === 'ended' || phase === 'cancelled') {
    if (!prior) return
    if (live && pedal && phase === 'ended') {
      prior.hold = true
      prior.tag.classList.add('echo')
      return
    }
    if (live)
      orbit.capture({ id, phase, x: prior.x, y: prior.y, force: prior.force, size: prior.size }, now)
    end(id)
    return
  }
  if (phase === 'began' && prior) {
    contact({ ...p, phase: 'cancelled' }, now)
  } else if (phase === 'moved' && (!prior || prior.hold)) return
  if (!Number.isFinite(p.x + p.y)) return
  const x = unit(p.x),
    y = unit(p.y)
  const force = unit(p.force ?? 0.48),
    size = unit(p.size ?? 0.42)
  if (live) {
    orbit.capture({ id, phase, x, y, force, size }, now)
    recent = now
  }
  if (phase === 'began') {
    if (hands.size >= 12) {
      const old =
        [...hands].find(([k, v]) => v.hold || k.startsWith('orbit:') || k.startsWith('demo:'))?.[0] ??
        hands.keys().next().value!
      const last = hands.get(old)!
      contact({ id: old, ...last, phase: 'cancelled' }, now)
    }
    const tag = document.createElement('div')
    tag.dataset.contact = id
    tag.className = 'note' + (id.startsWith('orbit:') ? ' echo' : '')
    $('#markers').append(tag)
    const finger = {
      x,
      y,
      force,
      size,
      speed: 0,
      midi: 0,
      born: now,
      last: now,
      hold: false,
      tag,
      anchor: x,
      pick: new Strummer(),
    }
    tune(finger)
    sound.start(id, finger)
    hands.set(id, finger)
    body.dataset.voices = String(hands.size)
    field?.strike(x, y, force)
  } else if (prior) {
    const speed = unit((Math.hypot(prior.x - x, prior.y - y) * 460) / Math.max(now - prior.last, 6))
    prior.speed = 0.42 * prior.speed + 0.58 * speed
    strum(prior, p, now)
    Object.assign(prior, { x, y, force, size, last: now })
    tune(prior)
    sound.move(id, prior)
  }
}
function retune() {
  keys = range(root, scale)
  rootButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === root)))
  $('#scale-label').textContent = pitches[root] + ' ' + (magnet ? scales[scale].name : 'Free pitch')
  const strip = $('#pitch')
  strip.replaceChildren()
  ticks = keys.map((key, i) => {
    const mark = document.createElement('div')
    mark.className = 'tick' + (i % scales[scale].steps.length === 0 ? ' root' : '')
    const label = document.createElement('span')
    label.textContent = note(magnet ? key : pitch((i + 0.5) / keys.length, keys, false))
    mark.append(label)
    strip.append(mark)
    return mark
  })
  for (const [id, f] of hands) {
    tune(f)
    sound.move(id, f)
  }
}
function setVoice(index: number) {
  if (options.tone === index) return
  options.tone = index
  choices.forEach((e) => e.setAttribute('aria-pressed', String(Number(e.dataset.tone) === index)))
  const palette = index === 3 ? 0 : index
  body.style.setProperty('--accent', colors[palette])
  sound.configure(options)
  for (const [k, f] of hands) sound.start(k, f)
  field?.tone(palette)
  toast(titles[index] + ' · ' + qualities[index])
}
function settings(open: boolean) {
  panels.hidden = !open
  $('#settings').setAttribute('aria-expanded', String(open))
}
function record() {
  unlock()
  if (orbit.state === 'recording' || orbit.state === 'armed') orbit.finish(performance.now())
  else {
    stopDemo()
    orbit.record(performance.now())
  }
  transport()
}
function playLoop() {
  if (!orbit.hasLoop || orbit.state === 'recording' || orbit.state === 'armed') return
  unlock()
  stopDemo()
  if (orbit.state === 'playing') orbit.stop()
  else orbit.play(performance.now())
  transport()
}
function stopDemo() {
  demoAt = null
  handToggle.hidden = true
  showMotion()
  if (recital.active) {
    recital.stop()
    for (const f of hands.values()) updateTag(f)
    if (hasFilm) switchView(cinema)
    else {
      scene.hidden = true
      cinema = false
      body.classList.remove('cinema')
      scene.setAttribute('aria-pressed', 'false')
      $('#scene span').textContent = 'Magnifico'
    }
  }
  for (const id of demoIds) end(id)
  demoIds.clear()
  if (lesson) {
    setTuning(lesson)
    lesson = undefined
    body.classList.remove('practicing')
    if (hasFilm) switchView(cinema)
    for (const f of hands.values()) updateTag(f)
  }
  $('#demo').innerHTML = icons.play + ' Demo'
  $('#demo').setAttribute('aria-pressed', 'false')
}
function demo(full = false, study = false, teach?: typeof practice) {
  if (demoAt !== null) {
    stopDemo()
    return
  }
  if (orbit.state === 'armed' || orbit.state === 'recording') {
    toast('Finish the recording first')
    return
  }
  unlock()
  orbit.stop()
  demoAt = performance.now()
  // The recorded solo and the hands share one clock. Lessons sound the instrument directly.
  if (teach && hand) {
    if (cinema) switchView(false)
    lesson = { root, scale, magnet, play: teach }
    setTuning(
      teach === playConcert ? { root: 0, scale: 3, magnet: false } : { root: 2, scale: 3, magnet: true },
    )
    body.classList.add('practicing')
    for (const f of hands.values()) updateTag(f)
  } else if (hasSolo && !study) {
    handToggle.hidden = (full && hasScene && !hasConcert) || !hand
    scene.hidden = false
    film.pause()
    film.hidden = true
    recital.start(full && hasScene ? 'scene' : 'solo', options.volume, cinema, (failed) => {
      stopDemo()
      if (failed) toast('Unable to play the recording. The instrument is still available.')
    })
    if (field && !cinema && (!full || hasConcert)) switchView(false, true)
  } else if (cinema) {
    film.currentTime = 0
    void film.play().catch(() => switchView(false))
  }
  $('#demo').innerHTML = icons.stop + ' Stop'
  $('#demo').setAttribute('aria-pressed', 'true')
  transport()
}
function perform(time: number) {
  if (demoAt === null || recital.active) return
  const dt = time - demoAt
  const limit = lesson ? (lesson.play === playConcert ? 71800 : 18000) : duration
  if (dt >= limit) {
    stopDemo()
    return
  }
  const motion = lesson?.play(Math.max(0, dt) * 0.001)
  if (motion) showMotion(motion)
  const fingers = motion
    ? motion.fingers.flatMap((f, i) =>
        f.age < 0
          ? []
          : [
              {
                id: 'demo:guide' + i,
                x: f.x / 143 + 0.5,
                y: f.z / 88.4 + 0.5,
                force: f.pressure,
                size: 0.58,
              },
            ],
      )
    : gestures(dt)
  for (const id of demoIds) {
    if (!fingers.some((f) => f.id === id)) {
      end(id)
      demoIds.delete(id)
    }
  }
  for (const p of fingers) {
    contact({ ...p, phase: demoIds.has(p.id) ? 'moved' : 'began' }, time)
    demoIds.add(p.id)
  }
}
let lastTransport = ''
function transport() {
  const { state, hasLoop } = orbit
  const stateKey = state + hasLoop
  if (stateKey !== lastTransport) {
    lastTransport = stateKey
    const writing = state === 'armed' || state === 'recording',
      playing = state === 'playing'
    body.dataset.loop = state
    body.classList.toggle('recording', writing)
    body.classList.toggle('playing', playing)
    $('.right').classList.toggle('saved', hasLoop && !writing)
    $('#take').hidden = !hasLoop || writing
    $('#record').setAttribute('aria-pressed', String(writing))
    const label = writing
      ? state === 'armed'
        ? 'Cancel'
        : 'Finish loop'
      : hasLoop
        ? 'Record new loop'
        : 'Record loop'
    $('#record').title = label + ' (R)'
    $('#record').setAttribute('aria-label', label)
    $('#rlabel').textContent = label
    $('#loop').innerHTML = playing ? icons.stop : icons.play
    $('#loop').title = (playing ? 'Stop' : 'Play') + ' loop (Shift+L)'
    $('#loop').setAttribute('aria-label', $('#loop').title)
    $('#length').textContent = (orbit.duration / 1000).toFixed(1) + ' s'
  }
  const width = orbit.progress
  if (state === 'recording') $('#rlabel').textContent = (width * 24).toFixed(1) + ' s'
  progress.style.transform = 'scaleX(' + width + ')'
}
function allOff() {
  pedal = false
  if (orbit.state === 'recording') orbit.finish(performance.now())
  orbit.stop()
  if (demoAt !== null) stopDemo()
  for (const f of hands.values()) f.tag.remove()
  hands.clear()
  body.dataset.voices = '0'
  sound.panic()
  transport()
}
function mode(active: boolean, force = false) {
  const changed = armed !== active
  armed = active
  sensor = force
  body.dataset.armed = String(armed)
  if (!active) allOff()
  else {
    unlock()
    settings(false)
    if (!changed) for (const id of hands.keys()) if (id.startsWith('pad:')) end(id)
  }
  if (native) {
    const arm = $('#arm')
    arm.setAttribute('aria-pressed', String(active))
    arm.innerHTML = icons.pad + (active ? ' Trackpad on <kbd>Esc</kbd>' : ' Play trackpad <kbd>T</kbd>')
  }
}
function toggle() {
  if (!host?.trackpad) return
  unlock()
  host.trackpad.postMessage(!armed)
}
if (native) {
  window.velaMode = mode
  window.velaContacts = (batch) => {
    if (!armed) return
    const now = performance.now()
    for (const p of batch) contact({ ...p, id: 'pad:' + p.id }, now)
  }
  $('#arm').onclick = toggle
}
function panic() {
  if (armed) host?.trackpad?.postMessage(false)
  mode(false)
  settings(false)
}
function sustain(value: boolean) {
  pedal = value
  if (!pedal) for (const [id, f] of hands) if (f.hold) contact({ id, ...f, phase: 'ended' })
}
canvas.onpointerdown = (e) => {
  if (armed || e.button !== 0) return
  e.preventDefault()
  unlock()
  canvas.setPointerCapture(e.pointerId)
  pointer(e, 'began')
}
function pointer(e: PointerEvent, phase: Point['phase']) {
  const id = 'pointer:' + e.pointerId
  const pressure =
    e.pointerType === 'mouse' || e.pressure === 0.5 || !e.pressure
      ? e.shiftKey
        ? 0.2
        : 0.58
      : e.pressure
  contact({
    phase,
    id,
    x: (e.clientX - canvas.offsetLeft) / canvas.clientWidth,
    y: (e.clientY - canvas.offsetTop) / canvas.clientHeight,
    force: pressure,
    size: e.pointerType === 'touch' ? unit(e.width / 38) : 0.48,
  })
}
canvas.onpointermove = (e) => {
  if (!armed && canvas.hasPointerCapture(e.pointerId)) pointer(e, 'moved')
}
canvas.onpointerup = (e) => pointer(e, 'ended')
canvas.onpointercancel = (e) => pointer(e, 'cancelled')
canvas.onlostpointercapture = (e) => {
  if (!hands.get('pointer:' + e.pointerId)?.hold) pointer(e, 'cancelled')
}
canvas.oncontextmenu = (e) => e.preventDefault()
const keyboard = 'ASDFGHJKL'
window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.altKey || event.ctrlKey || event.repeat || help.open || macInfo?.open)
    return
  const key = event.code.replace(/^(Key|Digit)/, '')
  if (key === 'Escape') {
    if (!panels.hidden) settings(false)
    else panic()
    return
  }
  if (
    (key === 'Enter' && event.target instanceof HTMLAnchorElement) ||
    event.target instanceof HTMLSelectElement ||
    (!panels.hidden && event.target instanceof HTMLInputElement)
  )
    return
  const idx = keyboard.indexOf(key)
  if (key === 'T' && native) toggle()
  else if (key === 'L' && event.shiftKey) playLoop()
  else if (key === 'V' && recital.active) switchView(false, !recital.split)
  else if (key === 'P' && hand && playConcert) demo(false, false, playConcert)
  else if (key === 'B' && hand) demo(false, false, event.shiftKey ? duet : practice)
  else if (key === 'M' && (hasFilm || recital.active) && !lesson) switchView(!cinema)
  else if (key === 'R') record()
  else if (key === 'Enter' && (event.shiftKey || !(event.target instanceof HTMLButtonElement)))
    demo(event.shiftKey)
  else if (key === 'Space') {
    if (!armed && (event.target as HTMLElement).matches('button:focus-visible')) return
    sustain(true)
  } else if (key === 'Slash' && event.shiftKey) $('#help').click()
  else if (['1', '2', '3'].includes(key) || (key === '4' && sound.hasOriginal)) setVoice(Number(key) - 1)
  else if (idx !== -1) {
    unlock()
    contact({
      id: 'key:' + key,
      x: (idx + 3.5) / keys.length,
      y: 0.49,
      force: event.shiftKey ? 0.26 : 0.58,
      size: 0.54,
      phase: 'began',
    })
  } else return
  event.preventDefault()
})
window.addEventListener('keyup', (e) => {
  const key = e.code.replace(/^Key/, '')
  if (key === 'Space') sustain(false)
  const id = 'key:' + key,
    f = hands.get(id)
  if (f && !f.hold) contact({ id, ...f, phase: 'ended' })
})
window.addEventListener('blur', panic)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) panic()
})
$('#settings').onclick = () => settings(!!panels.hidden)
$('#close-settings').onclick = () => settings(false)
document.addEventListener('pointerdown', (event) => {
  if (!panels.hidden && !(event.target as Element).closest('#settings,#panel')) settings(false)
})
choices.forEach((el) => (el.onclick = () => setVoice(Number(el.dataset.tone))))
rootButtons.forEach(
  (el, i) =>
    (el.onclick = () => {
      root = i
      retune()
    }),
)
const select = $<HTMLSelectElement>('#scale')
select.onchange = () => {
  scale = Number(select.value)
  retune()
}
const snap = $<HTMLInputElement>('#magnet')
snap.onchange = () => {
  magnet = snap.checked
  select.disabled = !magnet
  retune()
}
const volume = $<HTMLInputElement>('#volume')
let oldVolume = 70
function applyVolume() {
  options.volume = volume.valueAsNumber / 100
  recital.volume(options.volume)
  if (options.volume > 0) oldVolume = volume.valueAsNumber
  volume.style.setProperty('--v', volume.value + '%')
  $('#mute').innerHTML = options.volume ? icons.volume : icons.muted
  $('#mute').title = options.volume ? 'Mute' : 'Unmute'
  $('#mute').setAttribute('aria-label', $('#mute').title)
  sound.configure(options)
}
volume.oninput = applyVolume
$('#mute').onclick = () => {
  volume.value = String(options.volume ? 0 : oldVolume)
  applyVolume()
}
const space = $<HTMLInputElement>('#space')
space.oninput = () => {
  options.space = space.valueAsNumber / 100
  space.style.setProperty('--v', space.value + '%')
  $('#amount').textContent = space.value + '%'
  sound.configure(options)
}
$('#record').onclick = record
$('#loop').onclick = playLoop
$('#erase').onclick = () => {
  orbit.clear()
  transport()
  toast('Loop cleared')
}
$('#demo').onclick = (event) =>
  demo(event.shiftKey, event.altKey, !hasSolo && !event.altKey ? duet : undefined)
if (macInfo) {
  const openMac = () => {
    if (macInfo.open) return
    if (help.open) help.close()
    panic()
    macInfo.showModal()
  }
  $('#get-mac').onclick = openMac
  $('#close-mac').onclick = () => macInfo.close()
  macInfo.onclose = () => {
    if (location.hash === '#mac') history.replaceState(history.state, '', location.href.split('#')[0])
  }
  window.addEventListener('hashchange', () => {
    if (location.hash === '#mac') openMac()
    else if (macInfo.open) macInfo.close()
  })
  if (location.hash === '#mac') openMac()
}
$('#help').onclick = () => {
  panic()
  if (cinema) film.pause()
  help.showModal()
}
$('#close').onclick = () => help.close()
help.onclose = () => {
  if (cinema && !recital.active) void film.play().catch(() => switchView(false))
}
for (const panel of [help, macInfo]) {
  if (!panel) continue
  panel.onclick = (e) => {
    if (e.target !== panel) return
    const b = panel.getBoundingClientRect()
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
      panel.close()
  }
}
$('#play-score').onclick = () => {
  help.close()
  if (playConcert && hand) demo(false, false, playConcert)
}
$('#play-scene').onclick = () => {
  help.close()
  demo(true)
}
$('#try').onclick = () => {
  help.close()
  if (native) toggle()
  else $('#demo').click()
}
function fullscreen(on: boolean) {
  $('#full').innerHTML = on ? icons.shrink : icons.fullscreen
  $('#full').title = on ? 'Exit full screen' : 'Full screen'
  $('#full').setAttribute('aria-label', $('#full').title)
  body.classList.toggle('expanded', on)
}
if (native) window.velaFullscreen = fullscreen
document.onfullscreenchange = () => fullscreen(!!document.fullscreenElement)
$('#full').hidden = !native && !document.fullscreenEnabled
$('#full').onclick = async () => {
  if (host?.fullscreen) return host.fullscreen.postMessage(true)
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    toast('Full screen unavailable')
  }
}

let tip = ''
let lastFrame = 0
const echoes = new Map<string, Star>()
function frame(now: number) {
  const decay = Math.exp(-Math.max(0, now - lastFrame) * 0.013)
  lastFrame = now
  perform(now)
  orbit.tick(now)
  transport()
  const lit = new Set<number>()
  const playing: Star[] = []
  let spread = 0
  for (const [id, f] of hands) {
    if (now - f.last > 32 && f.speed > 0.003) {
      f.speed *= decay
      sound.move(id, f)
    }
    const s = { id, x: f.x, y: f.y, force: f.force, speed: f.speed, age: Math.max(0, now - f.born) }
    for (const prev of playing)
      spread = Math.max(spread, Math.hypot(prev.x - f.x, (prev.y - f.y) * 0.74))
    playing.push(s)
    lit.add(Math.min(keys.length - 1, Math.floor(f.x * keys.length)))
  }
  const pulls = playing.slice()
  for (const [id, echo] of echoes)
    if (!hands.has(id)) {
      echo.weight = (echo.weight ?? 1) * decay
      if (echo.weight < 0.015) echoes.delete(id)
      else pulls.push(echo)
    }
  for (const s of playing) echoes.set(s.id, { ...s })
  spread = Math.round(unit(spread * 1.16) * 125) / 125
  const played = playing.filter((s) => !s.id.startsWith('orbit:') && !s.id.startsWith('demo:'))
  const twist = dial.measure(
    played.length >= 2
      ? played
      : playing.filter((s) => s.id.startsWith('orbit:') || s.id.startsWith('demo:')),
  )
  if (spread !== options.spread || twist !== options.twist) {
    options.twist = twist
    body.dataset.twist = String(twist)
    options.spread = spread
    sound.configure(options)
  }
  ticks.forEach((el, i) => el.classList.toggle('lit', lit.has(i)))
  const next =
    orbit.state === 'armed'
      ? 'Play a note to start recording'
      : pedal
        ? 'Sustain'
        : armed && !hands.size && now - recent > 1200
          ? sensor
            ? 'Tap anywhere  ·  Slide for pitch  ·  Press for intensity'
            : 'Slide for pitch  ·  Touch only on this trackpad'
          : armed &&
              !plucks &&
              playing.length === 2 &&
              spread > 0.17 &&
              playing.every((s) => s.id.startsWith('pad:') && s.age > 400)
            ? 'Sweep a third finger across the light to pluck it'
            : demoAt !== null && !hands.size
              ? 'Demo'
              : ''
  if (next !== tip) {
    prompt.textContent = next
    tip = next
  }
  if (!help.open) {
    const score = recital.read((x, y, force) => field?.strike(x, y, force))
    if (score) {
      const motion = recital.split && showHand && hand ? recital.handMotion() : undefined
      showMotion(motion)
      if (motion) {
        score.stars = motion.fingers.flatMap((p, i) =>
          p.age < 0
            ? []
            : [
                {
                  id: 'demo:guide' + i,
                  x: p.x / 143 + 0.5,
                  y: p.z / 88.4 + 0.5,
                  force: p.pressure,
                  speed: 0.25,
                  age: p.age * 1000,
                },
              ],
        )
      }
      playing.push(...score.stars)
      pulls.push(...score.stars)
    }
    const level = Math.max(sound.level(), score?.level ?? 0)
    drawBanner?.(now, level)
    field?.draw(
      now,
      playing,
      level,
      Math.max(options.spread, score?.spread ?? 0),
      pulls,
      hands.size >= 2 ? options.twist : (score?.turn ?? options.twist),
      cinema,
      score?.sweep,
    )
  }
  requestAnimationFrame(frame)
}
retune()
transport()
try {
  if (
    canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
    })
  )
    field = new Field(canvas)
} catch (e) {
  console.warn('WebGL unavailable', e)
}
if (!field) {
  $('#fallback').hidden = false
  body.classList.add('only2d')
}
if (field) {
  createLesson($<HTMLCanvasElement>('#fingering'))
    .then((player) => {
      hand = player
      body.dataset.lesson = 'ready'
      $('#touch-tip').hidden = false
      $('#duet-tip').hidden = false
      $('#play-score-tip').hidden = !hasConcert
      handToggle.hidden =
        body.dataset.recital !== 'solo' && !(hasConcert && body.dataset.recital === 'scene')
      if (!hasSolo) $('#demo').title = 'Two-hand demo · Synth study (Enter)'
      $('#demo').title += ' · Trackpad lesson (B) · Two hands (Shift + B)'
      if (hasConcert) $('#demo').title += ' · Play the transcription (P)'
    })
    .catch((e) => {
      body.dataset.lesson = 'unavailable'
      console.warn('Hand preview unavailable', e)
    })
}
body.dataset.renderer = field ? 'three' : 'fallback'
body.dataset.ready = 'true'
requestAnimationFrame(frame)
