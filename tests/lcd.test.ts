import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  newWidget,
  widgetLimit,
  widgetKinds,
  widgetBox,
  position,
  widgetValue,
  paintWidgets,
} from '../apps/display/src/widgets'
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

test('LCD framing and port address persist and are bounded', () => {
  const p = { ...defaults, port: 2, led: 119, sync: true, zoom: 200, panX: 0, panY: 100 }
  assert.deepEqual(decodeProfile(encodeProfile(p)), p)
  assert.deepEqual(imageBounds(400, 200, 200, 200, 'cover', 200, 0, 100), [-0, -200, 800, 400])
  for (const extra of [
    { port: 5 },
    { led: 120 },
    { port: 1, led: 20 },
    { led: -1 },
    { zoom: 0 },
    { zoom: 301 },
    { panX: 100.1 },
    { panY: -1 },
  ])
    assert.throws(() => parseProfile({ ...p, ...extra }))
})

test('Custom LCD layers survive export, including precise positions and text', () => {
  const widgets = widgetKinds.map((kind, i) => ({
    ...newWidget(kind, i, 480, 320),
    x: 12.5,
    text: 'Ánh sáng',
  }))
  const p = { ...defaults, layout: 'custom' as const, widgets }
  assert.deepEqual(decodeProfile(encodeProfile(p)), p)
  assert.deepEqual(parseProfile({ ...defaults, widgets: undefined }).widgets, [])
  for (const widgets of [null, {}, Array(widgetLimit + 1).fill(p.widgets[0]), [false], [null]])
    assert.throws(() => parseProfile({ ...p, widgets }))
  for (const edit of [
    { x: NaN },
    { y: 101 },
    { y: -1 },
    { kind: 'remote' },
    { text: 'a'.repeat(49) },
    { size: 7 },
    { size: 321 },
    { size: 24.2 },
    { panel: 'yes' },
    { color: '#fff' },
  ])
    assert.throws(() => parseProfile({ ...p, widgets: [{ ...widgets[0], ...edit }] }))
})
test('Snap, precise movement and fitting keep layers inside all supported displays', () => {
  assert.equal(position(23.33, true), 25)
  assert.equal(position(23.33, false), 23.3)
  assert.equal(position(-5, true), 0)
  assert.equal(position(170, false), 100)
  for (const [x, y] of sizes) {
    for (const [w, h] of [
      [x, y],
      [y, x],
    ]) {
      for (const n of [0, 50, 100]) {
        const item = { ...newWidget('text', 0, w, h), x: n, y: n, size: 320 }
        const box = widgetBox(item, w, h, () => 2000)
        assert.ok(box.x >= box.width / 2 && box.x + box.width / 2 <= w)
        assert.ok(box.y >= box.height / 2 && box.y + box.height / 2 <= h)
      }
    }
  }
})
test('LCD renderer composes text, local clock and live readings without inventing missing values', () => {
  const now = new Date(2026, 2, 2, 7, 8, 9)
  const items = widgetKinds.map((kind, i) => newWidget(kind, i, 480, 320))
  const readings = { cpu: 0, gpu: null, cpuTemp: null, gpuTemp: 62.8, cpuMHz: 2401.2, gpuMHz: null }
  assert.equal(widgetValue(items[2], now), 'CPU  —%')
  const painted: string[] = []
  const ctx = {
    canvas: { width: 480, height: 320 },
    save() {},
    restore() {},
    beginPath() {},
    roundRect() {},
    fill() {},
    measureText: () => ({ width: 90 }),
    fillText: (s: string) => painted.push(s),
  } as unknown as CanvasRenderingContext2D
  paintWidgets(ctx, items, now, readings)
  assert.deepEqual(painted, [
    'LUMA',
    '07:08:09',
    'CPU  0%',
    'GPU  —%',
    'CPU  —°C',
    'GPU  63°C',
    'CPU  2401 MHz',
    'GPU  — MHz',
  ])
})
