import { copyFile, readFile, appendFile, writeFile, stat } from 'node:fs/promises'
const packages = [
  '@fontsource/cinzel',
  '@fontsource-variable/cormorant-garamond',
  'three',
  'lucide',
  '@fontsource-variable/manrope',
  '@fontsource-variable/dm-sans',
]
const notices = await Promise.all(
  packages.map(async (name) => {
    const license = await readFile('node_modules/' + name + '/LICENSE', 'utf8')
    return name + '\n\n' + license
  }),
)
notices.push('WebXR generic hand\n\n' + (await readFile('src/lesson/LICENSE-hand.txt', 'utf8')))
const magnifico = process.argv.includes('--magnifico')
if (magnifico) {
  // Fail a release if the local assets are missing, before producing a partial player.
  for (const name of [
    'Magnifico.jpg',
    'original.json',
    'fingering.json',
    'performance.mp4',
    'solo.json',
    'solo.mp4',
    'scene.json',
    'scene.mp4',
  ]) {
    const file = await stat('local/' + name)
    if (!file.isFile() || !file.size) throw Error('Missing Magnifico asset: ' + name)
  }
  notices.unshift(
    'Unofficial Foundation fan instrument. The MIT license covers the code and excludes the Foundation footage, audio, samples and music.',
  )
}
const text = (await readFile('LICENSE', 'utf8')) + '\n' + notices.join('\n\n')
await writeFile('dist/NOTICES.txt', text)
await appendFile('dist/index.html', '\n<!--\n' + text.replaceAll('-->', '-- >') + '\n-->\n')

// Explicit opt-in keeps private performances out of standard release builds.
if (!magnifico && !process.argv.includes('--with-local-media')) process.exit(0)

// The performance is a local, optional file. A source build without it
// still provides the model, the full synthesizer and every gesture.
try {
  await copyFile('local/performance.mp4', 'dist/performance.mp4')
  const html = await readFile('dist/index.html', 'utf8')
  await writeFile(
    'dist/index.html',
    html.replace('id="cinema"', 'id="cinema" data-source="performance.mp4"'),
  )
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}

// Embed optional stereo PCM in the offline HTML so no fetch, permission or
// decoder round trip can come between a touch and the recorded note.
try {
  const raw = await readFile('local/original.json', 'utf8')
  const bank = JSON.parse(raw)
  const names = ['attack', 'low', 'body', 'lead']
  if (
    bank.rate !== 32000 ||
    bank.clips?.length !== 4 ||
    bank.clips.some(
      (c, i) =>
        c.name !== names[i] ||
        typeof c.hz !== 'number' ||
        !(c.hz > 0) ||
        !/^([A-Za-z0-9+/]+)={0,2}$/.test(c.pcm) ||
        Buffer.from(c.pcm, 'base64').length % 4 !== 0,
    )
  )
    throw Error('Invalid local samples')
  const html = await readFile('dist/index.html', 'utf8')
  const data = JSON.stringify(bank).replaceAll('<', '\\u003c')
  await writeFile(
    'dist/index.html',
    html.replace(
      '</body>',
      '<script id="sample-bank" type="application/json">' + data + '</script></body>',
    ),
  )
  console.log('Original voice embedded with ' + bank.clips.length + ' local recordings.')
} catch (e) {
  if (e.code !== 'ENOENT') throw e
}

// Pair every local edit with its time-aligned animation data. These recordings
// are optional and never enter the source archive or a clean build.
const tracks = {}
for (const [name, frameCount] of [
  ['solo', 414],
  ['scene', 2154],
]) {
  let raw
  try {
    raw = await readFile('local/' + name + '.json', 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') continue
    throw error
  }
  const { fps, frames } = JSON.parse(raw)
  if (
    fps !== 30 ||
    frames.length < frameCount ||
    frames.some((row) => row.length !== 9 || !row.every(Number.isFinite))
  )
    throw Error('Incomplete visual data for ' + name)
  tracks[name] = { fps, frames: frames.slice(0, frameCount) }
  await copyFile('local/' + name + '.mp4', 'dist/' + name + '.mp4')
}
if (tracks.solo && tracks.scene) {
  try {
    const parts = JSON.parse(await readFile('local/fingering.json', 'utf8'))
    for (const k of ['melody', 'middle', 'bass']) {
      if (
        !parts[k]?.length ||
        parts[k].some(
          (phrase) =>
            phrase.length < 2 ||
            phrase.some(
              (row, j) =>
                row.length !== 4 ||
                !row.every(Number.isFinite) ||
                row[1] <= 0 ||
                (j && row[0] <= phrase[j - 1][0]),
            ),
        )
      )
        throw Error('Invalid fingering part ' + k)
    }
    tracks.parts = parts
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}
if (tracks.solo) {
  const html = await readFile('dist/index.html', 'utf8')
  await writeFile(
    'dist/index.html',
    html.replace(
      '</body>',
      '<script id="recitals" type="application/json">' +
        JSON.stringify(tracks).replaceAll('<', '\\u003c') +
        '</script></body>',
    ),
  )
  console.log('Synced demos', Object.keys(tracks).join(', '))
}
