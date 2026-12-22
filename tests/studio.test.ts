import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { compile, unpack, parseLayout } from '../packages/device-sdk/src/compile'
import { effectIds, makeLayer, parseConfig, presets } from '../packages/device-sdk/src/studio'
import { initial, route, reorder } from '../apps/hub/src/editor/model'
import { studioLayout } from '../apps/hub/src/editor/layout'
import { VirtualDevice } from '../drivers/virtual/src'
const native = createRequire(import.meta.url)('../services/runtime/luma.node')
test('all presets and effects compile to valid native frames and retain port boundaries', () => {
  const map = parseLayout(studioLayout(initial()))
  assert.equal(map.length, 200)
  for (const config of [
    ...presets,
    ...effectIds.map((effect) => ({ name: effect, duration: 2, layers: [makeLayer(effect)] })),
  ]) {
    const { points, layers } = compile(map, parseConfig(JSON.parse(JSON.stringify(config))))
    const rgb = native.renderScene(points, layers, 0.123, 0, 0)
    assert.equal(rgb.length, 200)
    const frame = unpack(map, rgb)
    assert.ok(frame.flat().every((c) => Number.isInteger(c) && c >= 0 && c <= 0xffffff))
    assert.ok(frame[3].every((c) => c === 0))
    assert.ok(frame[2].slice(60).every((c) => c === 0))
  }
})
test('single physical address for parallel zones, fan aliases and reversed mirror targets', () => {
  const scene = initial()
  const [a, b, c] = scene.fans
  const linked = route(scene, [a.id, b.id, c.id], 'mirror', 0, 0)
  const map = parseLayout(studioLayout(linked))
  assert.equal(map.length, 160)
  assert.equal(map[19].targets.includes('led:' + b.id + ':0'), true)
  assert.equal(map[0].targets.includes('led:' + b.id + ':19'), true)
  for (const [target, lights] of [
    ['group:top', 20],
    ['fan:' + b.id, 20],
    ['led:' + b.id + ':0', 1],
    ['fan:missing', 0],
    ['zone:hub-1', 7 * 8 + 8 + 8],
  ] as const) {
    const l = { ...makeLayer('static'), target, colorA: '#ff2244' }
    const { points, layers } = compile(map, { name: 'test', duration: 10, layers: [l] })
    const rgb = native.renderScene(points, layers, 0, 0, 0)
    assert.equal(rgb.filter(Boolean).length, lights, target)
    if (lights === 1) assert.equal(rgb[19], 0xff2244)
  }
})
test('reordering a template keeps hand-painted override on its calibrated physical LED', () => {
  const scene = initial()
  scene.fans[0].ink['hub-1:0'] = '#100020'
  scene.templates[0] = reorder(scene.templates[0], 0, 8)
  const map = studioLayout(scene)
  assert.equal(map[8].ink, 0x100020)
  assert.equal(map[0].ink, -1)
  const off = { ...makeLayer('static'), enabled: false }
  const program = compile(map, { name: 'ink', duration: 5, layers: [off] })
  const colors = native.renderScene(program.points, program.layers, 0, 0, 0)
  assert.equal(colors.filter(Boolean).length, 1)
  assert.equal(colors[8], 0x100020)
})
test('studio yields to calibration and restores latest frame before releasing the manual RGB base', () => {
  const d = new VirtualDevice(native.renderFrame)
  d.run({ op: 'brightness', value: 100 })
  const before = d.read()
  const frame = (color: number) => before.frame.map((p) => p.map(() => color))
  d.setStudio(frame(0xabcdef))
  d.run({ op: 'preview', value: frame(0x111111) })
  d.setStudio(frame(0x122334))
  assert.equal(d.read().frame[2][30], 0x111111)
  d.run({ op: 'preview', value: null })
  assert.equal(d.read().frame[2][30], 0x122334)
  d.setStudio(null)
  assert.deepEqual(d.read().frame, before.frame)
  assert.deepEqual(d.read().duties, before.duties)
})
test('scene parser rejects malformed effects, extreme values, duplicate keys and overfull layouts', () => {
  const l = makeLayer('chase')
  for (const bad of [
    { speed: 0 },
    { opacity: NaN },
    { effect: 'constructor' },
    { colorA: 'red' },
    { target: 'any' },
    { width: 1.1 },
    { scale: 11 },
    { path: 'device' },
  ])
    assert.throws(() => parseConfig({ ...presets[0], layers: [{ ...l, ...bad }] }))
  assert.throws(() => parseConfig({ ...presets[0], layers: [l, l] }))
  assert.throws(() =>
    parseConfig({ ...presets[0], layers: Array.from({ length: 17 }, () => makeLayer()) }),
  )
  const [p] = studioLayout(initial())
  assert.throws(() => parseLayout([p, p]))
  assert.throws(() => parseLayout([{ ...p, index: 60 }]))
  assert.throws(() => parseLayout([{ ...p, x: Infinity }]))
  assert.throws(() => parseLayout([{ ...p, port: -1 }]))
})
test('solo isolates enabled layers and empty fields return black output', () => {
  const layout = studioLayout(initial())
  const cfg = {
    name: 'layers',
    duration: 2,
    layers: [
      { ...makeLayer('static'), colorA: '#00ff00', solo: true },
      { ...makeLayer('static'), colorA: '#ff0000' },
    ],
  }
  const { points, layers } = compile(layout, cfg)
  assert.equal(native.renderScene(points, layers, 0, 0, 0)[0], 0xff00)
  const empty = compile([], cfg)
  assert.deepEqual(native.renderScene(empty.points, empty.layers, 0, 0, 0), [0])
})
