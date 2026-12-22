import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { VirtualDevice } from '../drivers/virtual/src/index'
const native = createRequire(import.meta.url)('../services/runtime/luma.node')
function create() {
  return new VirtualDevice(native.renderFrame)
}

test('virtual RGB maps all 280 addresses independently through Rust', () => {
  const device = create()
  device.run({ op: 'brightness', value: 100 })
  assert.deepEqual(
    device.read().frame.map((row) => row.length),
    [60, 20, 120, 20, 60],
  )
  let i = 0
  for (const [port, row] of device.read().frame.entries()) {
    for (let index = 0; index < row.length; index++) device.run({ op: 'pixel', port, index, color: ++i })
  }
  assert.deepEqual(
    device.read().frame.flat(),
    Array.from({ length: 280 }, (_, n) => n + 1),
  )
})
test('shifting animation does not leak between ports', () => {
  const device = create()
  const before = device.read()
  assert.equal(device.tick(), false)
  device.run({ op: 'animate', value: true })
  assert.equal(device.tick(), true)
  const after = device.read()
  after.frame.forEach((row, i) => assert.equal(row[0], before.frame[i].at(-1)))
  device.run({ op: 'pixel', port: 0, index: 0, color: 0 })
  assert.equal(device.read().frame[0][0], 0)
})
test('PWM modes enforce independent, shared and first-only controls', () => {
  const device = create()
  device.run({ op: 'speed', port: 9, value: 78 })
  assert.deepEqual(device.read().duties.slice(8), [45, 78])
  for (const value of ['shared', 'first']) {
    device.run({ op: 'mode', value })
    assert.throws(() => device.run({ op: 'speed', port: 9, value: 60 }))
    device.run({ op: 'speed', port: 0, value: 62 })
    assert.equal(device.read().duties[0], 62)
    assert.ok(
      device
        .read()
        .duties.slice(1)
        .every((d) => d === (value === 'shared' ? 62 : null)),
    )
  }
  device.run({ op: 'mode', value: 'independent' })
  assert.equal(device.read().duties[9], 78)
})
test('only validated simulation commands change state', () => {
  const d = create()
  const initial = d.read()
  for (const bad of [
    null,
    { op: 'connect' },
    { op: 'serial' },
    { op: 'mode', value: 'hardware' },
    { op: 'pixel', port: 1, index: 20, color: 0 },
    { op: 'speed', port: 0, value: NaN },
    { op: 'speed', port: 10, value: 10 },
    { op: 'brightness', value: -1 },
    { op: 'fill', port: 2, color: 0x1000000 },
    { op: 'caption', value: 'x'.repeat(25) },
  ]) {
    assert.throws(() => d.run(bad))
  }
  assert.deepEqual(d.read(), initial)
  d.run({ op: 'caption', value: 'Xin chào' })
  assert.equal(d.read().caption, 'Xin chào')
})
test('preview validates whole frames, leaves fan controls alone and restores manual RGB', () => {
  const d = create(),
    before = d.read()
  const send = (value: unknown) => d.run({ op: 'preview', value })
  assert.throws(() => send([[1]]))
  const frame = before.frame.map((row) => row.map(() => 0))
  send(frame)
  assert.ok(
    d
      .read()
      .frame.flat()
      .every((v) => v === 0),
  )
  assert.deepEqual(d.read().duties, before.duties)
  frame[4][0] = -1
  assert.throws(() => send(frame))
  assert.ok(
    d
      .read()
      .frame.flat()
      .every((v) => v === 0),
  )
  send(null)
  assert.deepEqual(d.read().frame, before.frame)
})
