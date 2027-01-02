import test from 'node:test'
import assert from 'node:assert/strict'
import { matchModel, pixels, settings, startBrightness } from '../services/runtime/src/physical'
const profile = (values: number[]) =>
  JSON.stringify({
    deviceConfig: JSON.stringify({
      a: { model: 'HID_LIGHT_1A86_8042', version: '1.2', lampEffectConfig: { fillCount: values } },
    }),
  })
const base = { level: 5, source: 2, rate: 24 }
test('Physical LED bridge rejects different layout or unknown hardware revision', () => {
  const valid = [60, 20, 120, 20, 60, 88, 0, 0, 0, 0, 0, 0]
  matchModel(profile(valid))
  assert.throws(() => matchModel(profile(valid).replace('1.2', '3.0')))
  assert.throws(() => matchModel(profile(valid.slice(0, 5))))
  assert.throws(() => matchModel(profile(valid).replace('1A86', 'AABB')))
})
test('Output options only accept bounded, complete LED controls', () => {
  for (const v of [
    { level: 101 },
    { level: 0 },
    { rate: 60 },
    { source: -1 },
    { source: 5, custom: [1] },
    { source: 6 },
  ])
    assert.throws(() => settings({ ...base, ...v }))
})
test('Physical output maps 368 LEDs, scales channels and paints port six independently', () => {
  const rows = [60, 20, 120, 20, 60].map((n, i) => Array(n).fill(i === 2 ? 0xff0000 : 0x00ff00))
  const b = pixels(rows, settings(base))
  assert.equal(b.length, 1104)
  assert.deepEqual(Array.from(b.subarray(0, 3)), [0, 13, 0])
  assert.deepEqual(Array.from(b.subarray(840, 843)), [13, 0, 0])
  const custom = Array(88).fill(0)
  custom[87] = 0x123456
  const raw = pixels(rows, settings({ ...base, level: 100, source: 5, custom }))
  assert.equal(raw.readUIntBE(1101, 3), 0x123456)
  assert.equal(raw.readUIntBE(1098, 3), 0)
})

test('Master brightness reaches custom port 6 once, including blackout', () => {
  const dark = [60, 20, 120, 20, 60].map((n) => Array(n).fill(0))
  const painted = settings({ ...base, level: 50, source: 5, custom: Array(88).fill(0xff0000) })
  assert.ok(pixels(dark, painted, 0).every((byte) => byte === 0))
  assert.equal(pixels(dark, painted, 50)[840], 64)
  const mirrored = [60, 20, 120, 20, 60].map((n) => Array(n).fill(0x800000))
  const buf = pixels(mirrored, settings({ ...base, level: 50 }), 50)
  assert.equal(buf[0], 64)
  assert.equal(buf[840], 64)
})

test('LED startup uses the choice in Effects, otherwise starts dim and preserves blackout', () => {
  assert.equal(startBrightness(85, null), 5)
  assert.equal(startBrightness(0, null), 0)
  assert.equal(startBrightness(41, 41), 41)
  assert.equal(startBrightness(85, 41), 5)
})
