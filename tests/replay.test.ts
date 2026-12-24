import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DeviceManager } from '../services/runtime/src/deviceManager'
import { replay, rgbOffset, maxBytes } from '../drivers/virtual/src/replay'
import { capacities } from '../packages/device-sdk/src/compile'
function record(n: number) {
  const m = new DeviceManager()
  assert.equal(m.recording('A'), null)
  m.command({ op: 'manager', action: 'standby' }, 0)
  m.command({ op: 'manager', action: 'claim' }, 0)
  for (let i = 0; i < n; i++)
    m.offer(
      capacities.map((len, j) => Array.from({ length: len }, (_, k) => i * 65536 + j * 256 + k)),
      i * 50,
    )
  return m
}
test('Rolling window preserves timing and all 280 RGB offsets', () => {
  const m = record(245)
  const rec = m.recording('A')!
  const raw = JSON.stringify(rec)
  assert.ok(raw.length < maxBytes)
  const clip = replay(raw)
  assert.equal(clip.frames.length, 240)
  assert.equal(clip.frames[0].ms, 0)
  assert.equal(clip.frames[239].ms, 11950)
  for (const [port, row] of clip.frames[0].colors.entries())
    for (const [k, v] of row.entries()) {
      assert.equal(v, 5 * 65536 + port * 256 + k)
      const at = rgbOffset(port, k)
      assert.deepEqual([...clip.frames[0].packet.slice(at, at + 3)], [5, port, k])
    }
  assert.equal(rgbOffset(4, 59), 845)
  assert.throws(() => rgbOffset(2, 120))
})
test('Invalid or mixed records are rejected before replay', () => {
  const data = record(3).recording('A')!
  const f = data.frames[0]
  const bad = (overrides: object) =>
    assert.throws(() => replay(JSON.stringify({ ...data, ...overrides })))
  bad({ layout: '00' + data.layout.slice(2) })
  bad({ version: 2 })
  bad({ frames: [] })
  bad({ frames: Array(241).fill(f) })
  bad({ frames: [f, { ...f, ms: 2 }, { ...f, ms: 1 }] })
  for (const hex of [
    '00',
    f.hex.slice(0, -2) + 'ZZ',
    f.hex.slice(0, 4) + 'FF' + f.hex.slice(6),
    f.hex.slice(0, 16) + 'FF' + f.hex.slice(18),
  ])
    bad({ frames: [{ ...f, hex }] })
  assert.throws(() => replay(' '.repeat(maxBytes + 1)))
})
test('Replaying packets cannot change ownership or a second receiver', () => {
  const a = record(3),
    b = record(1)
  const before = b.status(200)
  a.command({ op: 'manager', action: 'release' }, 200)
  const copy = a.recording('A')!
  replay(JSON.stringify(copy))
  assert.deepEqual(b.status(200), before)
  assert.equal(a.status(200).owner, 'none')
  a.command({ op: 'manager', action: 'claim' }, 201)
  assert.equal(a.recording('A'), null)
  assert.equal(copy.frames.length, 3)
})
