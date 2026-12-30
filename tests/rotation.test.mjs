import assert from 'node:assert/strict'
import test from 'node:test'
import { Rotation } from '../src/rotation.ts'
test('two fingers open and close the sound across the angle seam, changing pair releases it', () => {
  const dial = new Rotation()
  const read = (y, id = 'b') =>
    dial.measure([
      { id: 'a', x: 0.8, y: 0.5 },
      { id, x: 0.35, y },
    ])
  assert.equal(read(0.501), 0)
  assert.ok(Math.abs(read(0.499)) < 0.02)
  assert.ok(read(0.23) > 0.5)
  assert.equal(read(0.41, 'c'), 0)
  assert.ok(read(0.91, 'c') < -0.8)
  assert.equal(dial.measure([]), 0)
  assert.equal(read(0.91, 'c'), 0)
})
