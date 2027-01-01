import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  decodeProfile,
  defaults,
  dimensions,
  encodeProfile,
  imageBounds,
  parseProfile,
  saveProfile,
  sensors,
  sizes,
} from '../apps/display/src/lcd'
test('LCD profiles round-trip custom text and orientation without extra fields', () => {
  const p = { ...defaults, portrait: true, caption: 'Ánh sáng', sync: true }
  assert.deepEqual(decodeProfile(encodeProfile(p)), p)
  assert.deepEqual(parseProfile({ ...p, hidden: 'ignored' }), p)
  for (const [i, [w, h]] of sizes.entries()) assert.deepEqual(dimensions({ ...p, size: i }), [h, w])
})
test('LCD import rejects invalid sizes, remote images and malformed metadata', () => {
  for (const override of [
    { name: '  ' },
    { size: -1 },
    { size: 0.1 },
    { size: sizes.length },
    { brightness: 101 },
    { sync: 'false' },
    { layout: 'rgb' },
    { fit: 'stretch' },
    { caption: 'x'.repeat(25) },
    { accent: '#aaa' },
    { photo: 'https://invalid.invalid/still.png' },
    { photo: 'data:image/svg+xml;base64,AAAA' },
  ])
    assert.throws(() => parseProfile({ ...defaults, ...override }))
  assert.throws(() => decodeProfile('x'.repeat(1500001)))
  assert.throws(() =>
    decodeProfile(JSON.stringify({ format: 'luma.lcd', version: 2, profile: defaults })),
  )
})
test('LCD library updates names uniquely and enforces its bound', () => {
  const list = Array.from({ length: 12 }, (_, i) => ({ ...defaults, name: 'panel ' + i }))
  assert.throws(() => saveProfile(list, defaults))
  const next = saveProfile(list, { ...defaults, name: 'Panel 1', brightness: 40 })
  assert.equal(next.length, 12)
  assert.equal(next[0].brightness, 40)
  assert.equal(list[1].brightness, 100)
})
test('LCD fitting crops or letterboxes at center and metrics use only simulation time', () => {
  assert.deepEqual(imageBounds(400, 200, 200, 200, 'cover'), [-100, 0, 400, 200])
  assert.deepEqual(imageBounds(400, 200, 200, 200, 'contain'), [0, 50, 200, 100])
  for (let i = 0; i < 100; i++) {
    const { cpu, load } = sensors(i)
    assert.ok(cpu >= 42 && cpu <= 64 && load >= 15 && load <= 63)
  }
})

test('Wonder Vision dual view keeps native dimensions and validates the adjustable split', () => {
  const p = decodeProfile(readFileSync('docs/Wonder-Vision.luma-lcd.json', 'utf8'))
  assert.deepEqual(dimensions(p), [2400, 1080])
  assert.deepEqual(dimensions({ ...p, portrait: true }), [1080, 2400])
  const adjusted = { ...p, split: 63, swap: true }
  assert.deepEqual(decodeProfile(encodeProfile(adjusted)), adjusted)
  for (const split of [0, 34, 65.2, 66, null, '50']) assert.throws(() => parseProfile({ ...p, split }))
  assert.throws(() => parseProfile({ ...p, swap: 'no' }))
  const previous = decodeProfile(readFileSync('docs/Midnight.luma-lcd.json', 'utf8'))
  assert.equal(previous.split, 50)
  assert.equal(previous.swap, false)
})
