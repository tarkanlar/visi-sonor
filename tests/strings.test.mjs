import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Strummer } from '../src/strings.ts'
const a = { x: 0.2, y: 0.5 },
  b = { x: 0.8, y: 0.5 }
const p = (y, x = 0.5) => ({ x, y })
test('single pluck on a slow approach, immune to jitter until re-armed', () => {
  const pick = new Strummer()
  assert.equal(pick.cross(a, b, p(0.3), p(0.499), 10, 10), undefined)
  const hit = pick.cross(a, b, p(0.499), p(0.501), 20, 10)
  assert.ok(hit && Math.abs(hit.u - 0.5) < 1e-6 && hit.speed < 0.1)
  assert.equal(pick.cross(a, b, p(0.501), p(0.498), 120, 10), undefined)
  assert.equal(pick.cross(a, b, p(0.498), p(0.7), 140, 20), undefined)
  assert.equal(pick.cross(a, b, p(0.7), p(0.3), 160, 20).speed, 1)
})
test('reject extensions, ends and overlapping fingers, interpolate oblique sweeps', () => {
  const pick = new Strummer()
  assert.equal(pick.cross(a, b, p(0.1, 0.95), p(0.9, 0.95), 0, 20), undefined)
  assert.equal(pick.cross(a, b, p(0.1, 0.21), p(0.9, 0.21), 100, 20), undefined)
  assert.equal(pick.cross(a, a, p(0.1), p(0.9), 200, 20), undefined)
  const hit = pick.cross({ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.8 }, p(0.7, 0.3), p(0.2, 0.8), 250, 16)
  assert.ok(Math.abs(hit.x - 0.5) < 1e-6 && Math.abs(hit.y - 0.5) < 1e-6)
})
