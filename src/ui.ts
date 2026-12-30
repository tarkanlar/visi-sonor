import './sonor.css'
import { pumpitLink } from './pumpit'
import {
  AudioLines,
  Download,
  ArrowUpRight,
  Hand,
  Orbit,
  ChevronDown,
  Columns2,
  CircleHelp,
  Maximize,
  Minimize,
  Play,
  Repeat2,
  Square,
  Trash2,
  Touchpad,
  Volume2,
  VolumeX,
  X,
  Waves,
  SlidersHorizontal,
  Check,
  type IconNode,
} from 'lucide'
import { pitches, scales } from './tuning'
export const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
function icon(data: IconNode, size = 19, fill = false) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${data
    .map(
      ([tag, attr]) =>
        `<${tag} ${Object.entries(attr)
          .map(([k, v]) => (k === 'key' ? '' : k + '="' + v + '"'))
          .join(' ')}/>`,
    )
    .join('')}</svg>`
}
export const icons = {
  play: icon(Play, 15, true),
  stop: icon(Square, 13, true),
  pad: icon(Touchpad),
  volume: icon(Volume2),
  muted: icon(VolumeX),
  fullscreen: icon(Maximize, 18),
  shrink: icon(Minimize, 18),
  repeat: icon(Repeat2, 19),
  check: icon(Check, 17),
}
const logo = `<svg width="47" height="47" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true">
<circle cx="24" cy="24" r="16"/><circle cx="24" cy="24" r="19.5" stroke-dasharray="0.8 3.03"/>
<ellipse cx="24" cy="24" rx="23" ry="7" transform="rotate(-24 24 24)"/>
<path d="M24 3L24 45M14 15L24 36L34 15M19 15L24 27L29 15"/><path d="M24 14Q25 21 32 22Q25 23 24 30Q23 23 16 22Q23 21 24 14Z" fill="currentColor"/>
</svg>`
const button = (id: string, desc: string, contents: string) =>
  `<button id="${id}" aria-label="${desc}" title="${desc}">${contents}</button>`
const key = (k: string) => `<kbd>${k}</kbd>`
export const titles = ['Aria', 'Cipher', 'Abyss', 'Original']
export const qualities = [
  'Bowed strings and breath',
  'Clockwork echoes',
  'Low brass and deep resonance',
  'Sampled from Magnifico’s performance',
]
const hasPortrait = import.meta.env.MODE === 'magnifico'
const portrait = hasPortrait
  ? import.meta.glob<string>('../local/Magnifico.jpg', {
      eager: true,
      query: '?inline',
      import: 'default',
    })['../local/Magnifico.jpg']
  : import.meta.glob<string>('../assets/Visi-Sonor.png', {
      eager: true,
      query: '?inline',
      import: 'default',
    })['../assets/Visi-Sonor.png']
const project = 'https://github.com/tarkanlar/visi-sonor'
const downloads = project + '/releases/latest/download'
function macInfo() {
  return `
  <dialog id="mac-info" class="glass" aria-labelledby="mac-heading">
    <div class="title"><h2 id="mac-heading">Play on your trackpad</h2>${button('close-mac', 'Close Mac download', icon(X))}</div>
    <p>The Mac app follows each finger. Tap without clicking, slide to bend a note or play chords with both hands.</p>
    <a id="download-mac" href="${downloads}/Visi-Sonor.dmg">${icon(Download, 18)} Download for Mac</a>
    <small>macOS 13+ · Apple silicon and Intel · DMG</small>
    <ol>
      <li>Open <strong>Visi-Sonor.dmg</strong> and drag the app to <strong>Applications</strong>.</li>
      <li>Open <strong>Visi-Sonor</strong> from Applications.</li>
      <li>Press ${key('T')} to play and ${key('Esc')} to get your cursor back.</li>
    </ol>
    <details>
      <summary>If macOS can’t verify Visi-Sonor</summary>
      <p>Apple hasn’t notarized this app. Only continue if you trust this download. Stop if macOS reports damage or malware.</p>
      <p>After trying to open the app, go to <strong>System Settings → Privacy &amp; Security</strong>. Find Visi-Sonor, choose <strong>Open Anyway</strong> if available and confirm.</p>
      <a href="https://support.apple.com/en-us/102445" target="_blank" rel="noopener noreferrer">Apple’s guide to opening apps ${icon(ArrowUpRight, 15)}</a>
    </details>
    <div class="mac-links">
      <a id="mac-zip" href="${downloads}/Visi-Sonor-macOS-universal.zip">Download ZIP</a>
      <a id="mac-source" href="${project}#build-from-source" target="_blank" rel="noopener noreferrer">Build from source ${icon(ArrowUpRight, 15)}</a>
    </div>
  </dialog>`
}
export function makeUI(native: boolean, hasOriginal: boolean) {
  const voices = hasOriginal ? [3, 0, 1, 2] : [0, 1, 2]
  $('#interface').innerHTML = `
  <header>
    <h1>${logo}Visi-Sonor</h1>
    <div id="colors" role="group" aria-label="Voice">
      ${voices.map((i) => `<button class="material" data-tone="${i}" title="${qualities[i]} (${i + 1})" aria-pressed="${i === voices[0]}"><i></i>${titles[i]}</button>`).join('')}
    </div>
    <div class="utilities">
      <button id="scene" hidden title="Play with Magnifico (M)" aria-label="Play with Magnifico (M)" aria-pressed="false">
        <img src="${portrait}" alt="">${icon(Orbit, 21)}<span>Magnifico</span>
      </button>
      ${native ? '' : `<button id="get-mac" aria-label="Get the Mac app" title="Play with your Mac trackpad" aria-haspopup="dialog" aria-controls="mac-info">${icons.pad}<span>Mac app</span></button>`}
      <div id="level">${button('mute', 'Mute', icons.volume)}<input type="range" id="volume" min="0" max="100" value="70" aria-label="Volume"></div>
      <em></em>
      ${button('help', 'How to play (?)', icon(CircleHelp, 20))}
      ${button('full', 'Full screen', icons.fullscreen)}
    </div>
  </header>
  <div id="demonstration" hidden><canvas id="fingering" role="img" aria-label="Animated fingering on a Mac trackpad"></canvas><span id="instruction"></span></div>
  <div id="prompt" role="status"></div>
  <div id="pitch" aria-hidden="true"></div>
  <div id="score" hidden>
    <span></span>
    <div><svg viewBox="0 0 1080 48" preserveAspectRatio="none"><path/></svg>
      <svg viewBox="0 0 1080 48" preserveAspectRatio="none"><path/></svg>
      <input type="range" min="0" step="0.01" value="0" aria-label="Seek performance">
    </div>
    <output aria-live="off"></output>
    <button id="show-hand" hidden title="Show fingering" aria-label="Show fingering" aria-pressed="false">${icon(Hand, 16)}</button>
    <button id="split" title="Toggle split view (V)" aria-pressed="false">${icon(Columns2, 16)} Split view</button>
  </div>
  <footer>
    <div class="left">
      <button id="settings" title="Tuning and space" aria-expanded="false">${icon(SlidersHorizontal, 17)}<span id="scale-label"></span>${icon(ChevronDown, 15)}</button>
    </div>
    <div class="center">
      ${native ? `<button id="arm" class="primary">${icons.pad} Play trackpad ${key('T')}</button>` : '<span class="pointer-hint">Touch or drag to play</span>'}
      <button id="demo">${icons.play} Demo</button>
    </div>
    <div class="right">
      <button id="record" aria-label="Record loop" title="Record loop (R)"><span class="rec"></span><span id="rlabel">Record loop</span>${key('R')}</button>
      <div id="take" hidden><span id="length"></span>${button('loop', 'Play loop (Shift+L)', icons.repeat)}${button('erase', 'Clear loop', icon(Trash2, 16))}</div>
    </div>
  </footer>
  ${native ? '' : pumpitLink(icon(ArrowUpRight, 16))}
  <div id="progress"><div></div></div>
  <section id="panel" class="glass" hidden aria-label="Tuning">
    <div class="title"><h2>Tuning</h2>${button('close-settings', 'Close tuning', icon(X, 18))}</div>
    <div id="keys">${pitches.map((s, i) => `<button aria-pressed="${i === 2}">${s}</button>`).join('')}</div>
    <div class="select"><select id="scale" aria-label="Scale">${scales.map((s, i) => `<option value="${i}">${s.name}</option>`).join('')}</select>${icon(ChevronDown, 15)}</div>
    <label class="snap">Pitch snap<input type="checkbox" role="switch" id="magnet" checked><i></i></label>
    ${native ? '<label class="snap">Haptic plucks<input type="checkbox" role="switch" id="haptics" checked><i></i></label>' : ''}
    <label for="space">${icon(Waves, 17)} Space <output id="amount">55%</output></label>
    <input type="range" id="space" value="55" min="0" max="100" aria-label="Space">
  </section>
  <dialog id="guide" class="glass" aria-labelledby="how">
    <aside><img src="${portrait}" alt=""><span>${hasPortrait ? 'Magnifico Giganticus' : 'Visi-Sonor'}</span></aside>
    <article>
    <div class="title"><h2 id="how">Playing the Visi-Sonor</h2>${button('close', 'Close', icon(X))}</div>
    <p>${native ? 'Press <kbd>T</kbd> and place a finger anywhere on your trackpad. There’s no need to click. Press <kbd>Esc</kbd> to get your cursor back.' : 'Touch the field, click and drag, or play the middle row of your keyboard. <a href="${project}#play-on-a-mac" target="_blank" rel="noopener noreferrer">Get the Mac app</a> for direct multi-finger trackpad control.'}</p>
    <div class="tips">
      ${hasOriginal ? `<div><i>${icon(AudioLines, 17)}</i><span><strong>Original</strong> uses sounds sampled from Magnifico’s performance. Press ${key('4')} to select it. Choose <strong>Magnifico</strong> to play over the scene or <strong>Demo</strong> to hear the opening solo.</span></div>` : ''}
      <div><i>↔</i><span><strong>Slide sideways</strong> to bend pitch. Notes settle into your scale with pitch snap on.</span></div>
      <div><i>↕</i><span><strong>Move upward</strong> for a brighter tone. Press into a supported pad to swell a voice.</span></div>
      <div><i>⟳</i><span><strong>Twist two fingers</strong> like a dial. Turn clockwise to open the voice, counterclockwise to soften it. Spread them to widen the harmony.</span></div>
      <div><i>✧</i><span><strong>Hold two fingers apart.</strong> Sweep a third across their line of light to pluck a higher note. Sweep faster for a sharper attack.</span></div>
      <div><i>${icon(Repeat2)}</i><span><strong>Press R</strong>, play a phrase, then press R again. Your gestures repeat for you to play over. Up to 24 seconds.</span></div>
    </div>
    <dl>
      <div id="touch-tip" hidden><dt>Trackpad lesson</dt><dd>${key('B')}</dd></div>
      <div id="play-score-tip" hidden><dt><button id="play-score">${icon(Play, 12, true)} Play on instrument</button></dt><dd>${key('P')}</dd></div>
      <div id="duet-tip" hidden><dt>Two hands</dt><dd>${key('Shift')} ${key('B')}</dd></div>
      <div id="solo-tip" hidden><dt>Opening solo</dt><dd>${key('Enter')}</dd></div>
      <div id="scene-tip" hidden><dt><button id="play-scene">${icon(Play, 12, true)} Full scene</button></dt><dd>${key('Enter')} <small>with Shift</small></dd></div>
      <div id="film-tip" hidden><dt>Switch to Magnifico</dt><dd>${key('M')}</dd></div>
      <div><dt>Play notes</dt><dd>${key('A')} through ${key('L')}</dd></div>
      <div><dt>Sustain while held</dt><dd>${key('Space')}</dd></div>
      <div><dt>${hasOriginal ? 'Synth voices' : 'Change voice'}</dt><dd>${key('1')} ${key('2')} ${key('3')}</dd></div>
      <div><dt>Start or stop loop</dt><dd>${key('L')} <small>with Shift</small></dd></div>
      <div><dt>Stop everything</dt><dd>${key('Esc')}</dd></div>
    </dl>
    <button id="try" class="primary">${icon(AudioLines)} ${native ? 'Play trackpad' : 'Play demo'}</button>
  </article></dialog>
  ${native ? '' : macInfo()}
  <span id="snack" role="status" hidden></span>
  `
}
