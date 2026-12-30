// Publish only the player, its three performance clips, credits and share image.
import { copyFile, mkdir, readFile, readdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const site = 'release/site'
const files = new Map([
  ['index.html', 'dist/index.html'],
  ['NOTICES.txt', 'dist/NOTICES.txt'],
  ['duet.jpg', 'docs/duet.jpg'],
  ['performance.mp4', 'dist/performance.mp4'],
  ['solo.mp4', 'dist/solo.mp4'],
  ['scene.mp4', 'dist/scene.mp4'],
])
const html = await readFile('dist/index.html', 'utf8')
assert.match(html, /<video[^>]+data-source="performance.mp4"/)
assert.match(html, /<script id="sample-bank"/)
assert.match(html, /<script id="recitals"/)
assert.doesNotMatch(html, /data:(?:audio|video)\//)
await mkdir(site, { recursive: true })
for (const item of await readdir(site, { withFileTypes: true })) {
  assert.ok(item.isFile() && files.has(item.name), 'Unexpected file in ' + site)
}
for (const [name, source] of files) await copyFile(source, site + '/' + name)
