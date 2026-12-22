import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layoutPacket, rgbPacket, LeopardEmulator } from '../drivers/virtual/src/leopard'
import { DeviceManager } from '../services/runtime/src/deviceManager'
import { rates } from '../packages/device-sdk/src/manager'

const fill = (v: number) => [60, 20, 120, 20, 60].map((n) => Array<number>(n).fill(v))
function connected() {
  const m = new DeviceManager()
  m.command({ op: 'manager', action: 'standby' }, 0)
  m.command({ op: 'manager', action: 'claim' }, 0)
  m.offer(fill(1), 0)
  return m
}
test('Offline sample layout and packed RGB preserve five strip boundaries', () => {
  assert.equal(
    Buffer.from(layoutPacket()).toString('hex'),
    '552522000000000019000102030405060708090a0b3c1478143c0000000000000078',
  )
  const payload = Array.from({ length: 840 }, (_, i) => (i * 71 + 13) % 251)
  const bytes = Buffer.from(payload)
  let cursor = 0
  const frame = fill(0).map((row) => row.map(() => bytes.readUIntBE(cursor++ * 3, 3)))
  const packet = rgbPacket(frame)
  assert.deepEqual(Array.from(packet), [
    0x55,
    0x25,
    0x21,
    0,
    0,
    0,
    3,
    0x49,
    ...payload,
    payload.reduce((a, b) => a ^ b, 0),
  ])
  const hub = new LeopardEmulator()
  assert.throws(() => hub.receive(layoutPacket()))
  assert.ok(hub.claim('luma'))
  assert.throws(() => hub.receive(packet))
  hub.receive(layoutPacket())
  hub.receive(packet)
  assert.deepEqual(hub.frame, frame)
  hub.release('luma')
  assert.ok(hub.claim('luma'))
  assert.throws(() => hub.receive(packet))
})
test('Receiver rejects non-LED commands, partial frames, bad checksums and invalid data', () => {
  const hub = new LeopardEmulator()
  hub.claim('luma')
  const bad = layoutPacket()
  bad[21]++
  assert.throws(() => hub.receive(bad))
  hub.receive(layoutPacket())
  const good = rgbPacket(fill(8))
  hub.receive(good)
  for (const i of [0, 2, 7, 8, 848]) {
    const broken = good.slice()
    broken[i] ^= 1
    assert.throws(() => hub.receive(broken))
  }
  assert.throws(() => hub.receive(good.subarray(0, 848)))
  assert.deepEqual(hub.frame, fill(8))
  assert.throws(() => rgbPacket(fill(0).slice(1)))
  const short = fill(0)
  short[1].pop()
  assert.throws(() => rgbPacket(short))
  for (const v of [-1, 0x1000000, NaN, 1.1]) assert.throws(() => rgbPacket(fill(v)))
})
test('Only an explicit claim from standby can take an idle hub', () => {
  const m = new DeviceManager()
  const claim = { op: 'manager', action: 'claim' } as const
  m.offer(fill(0), 0)
  assert.throws(() => m.command(claim, 0))
  m.command({ op: 'manager', action: 'vendor', value: true }, 0)
  m.command({ op: 'manager', action: 'standby' }, 0)
  m.command(claim, 0)
  m.close()
  assert.equal(m.status(1).owner, 'vendor')
  m.command({ op: 'manager', action: 'standby' }, 2)
  m.command({ op: 'manager', action: 'vendor', value: false }, 3)
  m.offer(fill(1), 4)
  assert.equal(m.status(4).bytes, 0)
  m.command(claim, 5)
  m.command({ op: 'manager', action: 'vendor', value: true }, 6)
  assert.equal(m.status(6).owner, 'luma')
  m.command({ op: 'manager', action: 'plug', value: false }, 7)
  m.command(claim, 8)
  m.command({ op: 'manager', action: 'plug', value: true }, 9)
  m.offer(fill(2), 10)
  assert.equal(m.status(10).owner, 'none')
  assert.equal(m.status(10).bytes, 34)
  assert.equal(m.status(10).received, null)
})
test('Only latest changes are sent and static frames stay silent', () => {
  const m = connected()
  assert.equal(m.status(0).bytes, 883)
  m.offer(fill(2), 1)
  m.offer(fill(3), 2)
  m.advance(41)
  assert.equal(m.status(41).frames, 1)
  m.advance(42)
  assert.equal(m.status(42).replaced, 1)
  assert.deepEqual(m.status(42).received, fill(3))
  m.offer(fill(4), 43)
  m.offer(fill(3), 44)
  m.advance(120)
  m.offer(fill(3), 1100)
  assert.equal(m.status(1100).frames, 2)
  assert.equal(m.status(1100).fps, 0)
  assert.equal(m.nextWake(1100), null)
})
test('Rate limits hold under 1000 updates per second', () => {
  for (const value of rates) {
    const m = new DeviceManager()
    assert.equal(m.status(0).rate, 24)
    m.command({ op: 'manager', action: 'rate', value }, 0)
    m.command({ op: 'manager', action: 'standby' }, 0)
    m.command({ op: 'manager', action: 'claim' }, 0)
    for (let t = 0; t < 3000; t++) {
      m.offer(fill(t), t)
      assert.ok(m.status(t).fps <= value)
    }
    assert.equal(m.status(2999).frames, value * 3)
  }
})
test('Timeout, corruption, close and crash discard pending work across sessions', () => {
  for (const value of ['timeout', 'crash', 'corrupt', 'close'] as const) {
    const m = connected()
    m.offer(fill(2), 1)
    if (value === 'close') m.close()
    else m.command({ op: 'manager', action: 'fail', value }, 2)
    if (value === 'timeout') {
      assert.equal(m.nextWake(2), 452)
      m.offer(fill(3), 400)
      m.advance(451)
      assert.equal(m.status(451).waiting, true)
      m.advance(452)
    }
    assert.equal(m.nextWake(453), null)
    assert.equal(m.status(453).owner, 'none')
    assert.equal(m.status(453).errors, value === 'close' ? 0 : 1)
    m.command({ op: 'manager', action: 'standby' }, 500)
    m.command({ op: 'manager', action: 'claim' }, 500)
    m.advance(800)
    assert.equal(m.status(800).frames, 1)
    m.offer(fill(1), 801)
    assert.equal(m.status(801).frames, 2)
    assert.deepEqual(m.status(801).received, fill(1))
  }
})
test('Changing the rate preserves recent sends and avoids a burst', () => {
  const m = connected()
  for (let t = 1; t < 900; t++) m.offer(fill(t), t)
  const count = m.status(900).frames
  m.command({ op: 'manager', action: 'rate', value: 12 }, 900)
  m.advance(999)
  assert.equal(m.status(999).frames, count)
  const next = m.nextWake(999)!
  assert.ok(next >= 1000)
  m.advance(next)
  assert.equal(m.status(next).fps, 12)
  assert.deepEqual(m.status(next).received, fill(899))
})
test('Diagnostic log is bounded, clearable and does not own the session', () => {
  const m = connected()
  for (let t = 1; t <= 100; t++) m.offer(fill(t), 1000 * t)
  assert.equal(m.status(100000).logs.length, 60)
  m.command({ op: 'manager', action: 'clear' }, 100000)
  assert.equal(m.status(100000).logs.length, 0)
  assert.equal(m.status(100000).owner, 'luma')
})
