// Only the clean browser build and its share image belong on the public site.
import { copyFile, mkdir, readFile, readdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const site = 'release/site'
const files = new Map([
  ['index.html', 'dist/index.html'],
  ['NOTICES.txt', 'dist/NOTICES.txt'],
  ['duet.jpg', 'docs/duet.jpg'],
])
const html = await readFile('dist/index.html', 'utf8')
assert.doesNotMatch(
  html,
  /<script[^>]+id="(?:sample-bank|recitals)"|<video[^>]+data-source=|data:(?:audio|video)\//,
)
await mkdir(site, { recursive: true })
for (const item of await readdir(site, { withFileTypes: true })) {
  assert.ok(item.isFile() && files.has(item.name), 'Unexpected file in ' + site)
}
for (const [name, source] of files) await copyFile(source, site + '/' + name)
