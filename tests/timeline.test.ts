import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { initial } from '../apps/hub/src/editor/model'
import { studioLayout } from '../apps/hub/src/editor/layout'
import { readTemplate, writeTemplate } from '../apps/hub/src/editor/templateFile'
import { compile } from '../packages/device-sdk/src/compile'
import { makeLayer, parseConfig } from '../packages/device-sdk/src/studio'
import { timeline, controls, emptyTrack, parseTrack } from '../packages/device-sdk/src/timeline'
import { DeviceManager } from '../services/runtime/src/deviceManager'
const rust = createRequire(import.meta.url)('../services/runtime/luma.node')
const scene = initial(),
  layout = studioLayout(scene)
const key = { at: 1, colorA: '#0000ff', colorB: '#000000', speed: 3, opacity: 1 }
const layer = { ...makeLayer('static'), colorA: '#ff0000', track: { ...emptyTrack(), keys: [key] } }
const cfg = { name: 'Mix', duration: 4, layers: [layer] }
test('Seeking samples color and integrated speed without depending on previous frames', () => {
  const data = parseConfig(JSON.parse(JSON.stringify(cfg)))
  const { points, layers } = compile(layout, data)
  const program = timeline(layout, data)!
  const half = controls(program, 2, 0, 0)
  assert.equal(half[0], 3)
  assert.equal(half[1], 0x800080)
  assert.equal(rust.renderTimed(points, layers, 2, 0, 0, half)[0], 0x800080)
  assert.throws(() => rust.renderTimed(points, layers, 2, 0, 0, [0, 1]))
  assert.deepEqual(controls(program, 2, 0, 0), half)
  assert.equal(timeline(layout, { ...cfg, layers: [makeLayer()] }), undefined)
})
test('Delay, stagger and event scope follow addressed fan order', () => {
  const p = timeline(layout, {
    ...cfg,
    layers: [{ ...layer, track: { ...layer.track, event: 1, delay: 1, stagger: 0.5 } }],
  })!
  assert.equal(controls(p, 2, 0, 0)[3], 0)
  const start = controls(p, 0, 1, 0.25)
  assert.equal(start[3], 1)
  assert.equal(start[83], 0)
  assert.equal(controls(p, 0, 1, 0.375)[83], 1)
})
test('Fade and wipe, invalid inputs and per-fan zone isolation', () => {
  for (const transition of ['fade', 'wipe'] as const) {
    const program = timeline(layout, {
      ...cfg,
      layers: [{ ...layer, track: { ...layer.track, transition } }],
    })!
    const values = controls(program, 2, 0, 0)
    if (transition === 'fade') assert.equal(values[3], 0)
    else {
      assert.equal(values[1], 255)
      assert.equal(values[19 * 4 + 1], 0xff0000)
    }
  }
  for (const keys of [[key, key], [{ ...key, speed: 0 }], [{ ...key, at: 2 }]])
    assert.throws(() => parseTrack({ ...emptyTrack(), keys }))
  const target = 'part:' + scene.fans[0].id + ':hub-1'
  const data = parseConfig({ ...cfg, layers: [{ ...layer, target }] })
  const { points, layers } = compile(layout, data)
  assert.equal(rust.renderScene(points, layers, 0, 0, 0).filter(Boolean).length, 8)
})
test('Fan shell survives template export without changing calibrated order', () => {
  const t = { ...scene.templates[0], blades: 7, frame: 'round' as const, core: 10 }
  const copy = readTemplate(writeTemplate(t))
  assert.equal(copy.frame, 'round')
  assert.equal(copy.blades, 7)
  assert.equal(copy.core, 10)
  assert.throws(() => writeTemplate({ ...t, blades: 16 }))
})
test('Two independent virtual receivers model latency and bandwidth without stale delivery', () => {
  const a = new DeviceManager(),
    b = new DeviceManager()
  const frame = [60, 20, 120, 20, 60].map((n) => Array(n).fill(1))
  for (const h of [a, b]) {
    h.command({ op: 'manager', action: 'standby' }, 0)
    h.command({ op: 'manager', action: 'claim' }, 0)
  }
  b.command({ op: 'manager', action: 'delay', value: 50 }, 0)
  b.command({ op: 'manager', action: 'bandwidth', value: 8 }, 0)
  a.offer(frame, 0)
  b.offer(frame, 0)
  assert.equal(a.status(0).frames, 1)
  b.advance(150)
  assert.equal(b.status(150).frames, 0)
  b.advance(154)
  assert.equal(b.status(154).frames, 1)
  b.offer(
    frame.map((row) => row.map(() => 2)),
    155,
  )
  b.command({ op: 'manager', action: 'plug', value: false }, 160)
  b.advance(500)
  assert.equal(b.status(500).received, null)
  assert.equal(a.status(500).owner, 'luma')
})
