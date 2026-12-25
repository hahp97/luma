import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { relaySegments } from '../packages/device-sdk/src/relay'
import { compile } from '../packages/device-sdk/src/compile'
import { parseConfig, presets } from '../packages/device-sdk/src/studio'
import { timeline, emptyTrack } from '../packages/device-sdk/src/timeline'
import { parsePack, collectionFile } from '../packages/device-sdk/src/pack'
import { initial, route, append, upsert, makeFan, gpuCable } from '../apps/hub/src/editor/model'
import { studioLayout } from '../apps/hub/src/editor/layout'
const scene = initial(),
  t = gpuCable(),
  wire = makeFan(t.id, 0, 0)
const layout = studioLayout(append(upsert(scene, t), [wire]))
const preset = presets.find((p) => p.name === 'Relay Comet')!
const relay = [
  { id: wire.id, reverse: true },
  { id: scene.fans[3].id, reverse: false },
]
const layer = { ...preset.layers[0], relay }
const cfg = { ...preset, layers: [layer] }
test('Custom relay visits a reversed cover first and keeps physical address order unchanged', () => {
  const segments = relaySegments(layout, layer)
  assert.deepEqual(
    segments.slice(0, 2).map((s) => s.id),
    relay.map((s) => s.id),
  )
  const path = segments.flatMap((s) => s.indices)
  assert.equal(new Set(path).size, layout.length)
  assert.equal(path.length, layout.length)
  const address = layout.filter((p) => p.targets.includes('cables'))
  assert.equal(layout[path[0]], address.at(-1))
  assert.equal(layout[path[19]], address[0])
  const { points, layers } = compile(layout, cfg)
  assert.deepEqual(points, compile(layout, preset).points)
  const render = createRequire(import.meta.url)('../services/runtime/luma.node').renderScene
  for (const i of [0, 19, 20, 39, 40]) {
    const frame = render(points, layers, (i + 0.001) / path.length / layer.speed, 0, 0)
    assert.equal(frame[path[i]], 0xdbfffa)
  }
})
test('Relay survives scene packs and stagger follows the same device order', () => {
  assert.deepEqual(parsePack(JSON.parse(collectionFile('test', [cfg]))).scenes[0], cfg)
  const program = timeline(layout, { ...cfg, layers: [{ ...layer, track: emptyTrack() }] })!
  relaySegments(layout, layer).forEach((segment, i) =>
    segment.indices.forEach((j) => assert.equal(program.rows[0].order[j], i)),
  )
  for (const bad of [
    null,
    {},
    [null],
    [relay[0], relay[0]],
    [{ id: '../', reverse: false }],
    [{ id: 'ok', reverse: 1 }],
    Array.from({ length: 281 }, (_, i) => ({ id: String(i), reverse: false })),
  ]) {
    assert.throws(() => parseConfig({ ...cfg, layers: [{ ...layer, relay: bad }] }))
  }
})
test('Missing devices fall back safely and targeting limits the custom path', () => {
  assert.deepEqual(
    relaySegments(layout, { ...layer, relay: [{ id: 'missing', reverse: true }] }),
    relaySegments(layout, preset.layers[0]),
  )
  assert.deepEqual(
    relaySegments(layout, { ...layer, target: 'cables' }).map((s) => s.id),
    [wire.id],
  )
  assert.equal(relaySegments([], layer).length, 0)
})
test('A mirrored branch selected before its source resolves to a single source segment', () => {
  const [a, b] = scene.fans
  const shared = route(scene, [b.id, a.id], 'mirror', 0, 0)
  const groups = relaySegments(studioLayout(shared), { ...layer, target: 'fan:' + a.id })
  assert.equal(groups.length, 1)
  assert.equal(groups[0].id, b.id)
  assert.equal(groups[0].indices.length, 20)
})
