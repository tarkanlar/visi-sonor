import assert from 'node:assert/strict'
import test from 'node:test'
import { Orbit } from '../src/orbit.ts'

function setup() {
  const events = []
  const active = new Map()
  const orbit = new Orbit((point) => {
    events.push(point)
    assert.ok(point.id.startsWith('orbit:'))
    assert.equal(active.has(point.id), point.phase !== 'began', point.id + ' ' + point.phase)
    if (point.phase === 'ended' || point.phase === 'cancelled') active.delete(point.id)
    else active.set(point.id, point)
  })
  const put = (time, id, phase, values = {}) =>
    orbit.capture({ id, phase, x: 0, y: 1, size: 0.5, force: 0.25, ...values }, time)
  return { orbit, put, events, active }
}

test('starts on first touch and plays pressure, size and position independently for each finger', () => {
  const { orbit, put, active } = setup()
  orbit.record(1)
  put(10, 'orbit:1', 'began')
  put(20, '2', 'moved')
  orbit.tick(30_000)
  assert.equal(orbit.state, 'armed')
  put(30_010, 'a', 'began')
  put(30_010, 'b', 'began', { x: 1 })
  assert.equal(orbit.state, 'recording')
  put(30_070, 'a', 'moved', { x: 1, y: 0, force: 0.75, size: 1 })
  put(30_110, 'a', 'ended')
  put(30_410, 'b', 'moved', { x: 0 })
  put(30_510, 'b', 'cancelled')
  orbit.finish(31_010)
  assert.equal(orbit.duration, 1000)
  assert.equal(orbit.progress, 0)
  assert.equal(orbit.state, 'playing')
  assert.equal(active.size, 2)
  orbit.tick(31_040)
  assert.deepEqual(active.get('orbit:a'), {
    id: 'orbit:a',
    phase: 'moved',
    x: 0.5,
    y: 0.5,
    force: 0.5,
    size: 0.75,
  })
  orbit.tick(31_210)
  assert.equal(active.size, 1)
  assert.equal(active.get('orbit:b').x, 1, 'holds position during a pause in motion')
  orbit.tick(31_410)
  assert.equal(active.get('orbit:b').x, 0)
  orbit.tick(31_510)
  assert.equal(orbit.progress, 0.5)
  assert.equal(active.size, 0)
  orbit.tick(32_010)
  assert.equal(active.size, 2)
  orbit.stop()
  assert.equal(active.size, 0)
})

test('sub-frame taps and reused IDs retain their attacks across a loop seam', () => {
  const { orbit, put, events, active } = setup()
  orbit.record(0)
  for (const time of [0, 8, 19, 592]) {
    put(time, '1', 'began')
    put(time + 1, '1', 'moved', { force: 0.95 })
    put(time + 2, '1', 'moved', { force: 0.1 })
    put(time + 4, '1', 'ended')
  }
  orbit.finish(600)
  orbit.tick(630)
  assert.equal(active.size, 0)
  assert.equal(events.filter((p) => p.phase === 'ended').length, 3)
  assert.equal(events.filter((p) => p.force === 0.95).length, 3)
  orbit.tick(1202)
  assert.equal(events.filter((p) => p.phase === 'began').length, 5)
  assert.equal(active.size, 1)
  orbit.clear()
  assert.equal(active.size, 0)
  assert.equal(orbit.hasLoop, false)
  assert.equal(orbit.duration, 0)
  orbit.play(1500)
  assert.equal(orbit.state, 'idle')
})

test('an interrupted replacement preserves the take, and held notes release on wrap and stop', () => {
  const { orbit, put, active } = setup()
  orbit.record(0)
  put(1, 'a', 'began')
  orbit.finish(101)
  assert.equal(orbit.duration, 600)
  orbit.tick(201)
  assert.equal(active.size, 0)
  orbit.tick(701)
  assert.equal(active.size, 1)
  orbit.record(702)
  assert.equal(active.size, 0)
  orbit.finish(703)
  assert.equal(orbit.state, 'idle')
  assert.equal(orbit.hasLoop, true)
  orbit.record(710)
  put(730, 'b', 'began')
  orbit.stop()
  orbit.play(800)
  assert.ok(active.has('orbit:a'))
  assert.equal(active.size, 1)
  orbit.clear()
  assert.equal(active.size, 0)
})

test('auto-finishes at 24 seconds and seeks after a long suspension without a note burst', () => {
  const { orbit, put, events, active } = setup()
  orbit.record(0)
  put(0, 'held', 'began')
  for (let time = 100; time <= 20_000; time += 100) {
    put(time, 'tap', 'began')
    put(time + 5, 'tap', 'ended')
  }
  orbit.tick(21_000)
  assert.equal(orbit.progress, 0.875)
  orbit.tick(24_000)
  assert.equal(orbit.state, 'playing')
  assert.equal(orbit.duration, 24_000)
  orbit.tick(24_000 * 301 + 21_000)
  assert.equal(active.size, 1)
  assert.equal(orbit.progress, 0.875)
  assert.ok(events.every((p) => p.id === 'orbit:held'))
  orbit.tick(24_000 * 302)
  assert.equal(active.size, 1)
  assert.equal(events.at(-2).phase, 'ended')
  assert.equal(events.at(-1).phase, 'began')
  orbit.stop()
  assert.equal(active.size, 0)
})
