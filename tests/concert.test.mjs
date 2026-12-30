import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { range, note, pitch } from '../src/tuning.ts'
import { concert, fingerNote } from '../src/lesson/concert.js'
import { contactFrames } from '../scripts/gesture-audio.mjs'

test('concert clock, free-pitch lanes and sounding hands agree at 60 Hz', async (t) => {
  const load = async (name) =>
    JSON.parse(await readFile(new URL('../local/' + name + '.json', import.meta.url), 'utf8'))
  const parts = await load('fingering').catch((error) => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (!parts) return t.skip('No local transcription')
  const { frames } = await load('scene')
  const at = (t) => concert(t, parts, frames)
  const batches = contactFrames(at, 71.8)
  assert.equal(batches.length, 4308)
  const keys = range(0, 3),
    active = new Set()
  const expected = ['melody', 'middle', 'bass'].map((k) =>
    parts[k].flatMap((p) => [Math.max(0, Math.ceil(p[0][0] * 60 - 1e-6)), Math.ceil(p.at(-1)[0] * 60 - 1e-6)]),
  )
  const changes = [[], [], []]
  batches.forEach((batch, frame) => {
    const pose = at(frame / 60)
    for (const point of batch) {
      const i = Number(point.id)
      assert.ok(i >= 0 && i <= 2)
      if (point.phase !== 'moved') changes[i].push(frame)
      if (point.phase === 'ended') active.delete(i)
      else {
        active.add(i)
        assert.equal(fingerNote(pose.fingers[i].x), note(pitch(point.x, keys, false)))
        assert.equal(point.force, pose.fingers[i].pressure)
      }
    }
    pose.fingers.forEach((f, i) => assert.equal(active.has(i), f.age >= 0))
  })
  assert.deepEqual(changes, expected)
  assert.equal(active.size, 0)
})
