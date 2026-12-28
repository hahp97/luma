import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { compile } from '../packages/device-sdk/src/compile'
import { makeLayer, parseConfig, type Layer } from '../packages/device-sdk/src/studio'
import { timeline, emptyTrack, controls } from '../packages/device-sdk/src/timeline'
import { parsePack, collectionFile } from '../packages/device-sdk/src/pack'

const rust = createRequire(import.meta.url)('../services/runtime/luma.node')
const layout = Array.from({ length: 4 }, (_, index) => ({
  port: 0,
  index,
  x: index / 4,
  y: 0,
  ink: -1,
  local: index / 4,
  targets: index < 2 ? ['fan:a'] : ['fan:b', 'cables'],
}))
const gradient = [{ at: 0.5, color: '#00ff00' }]
const layer = { ...makeLayer('static'), colorA: '#ff0000', colorB: '#0000ff', gradient }
const cfg = (...layers: Layer[]) => ({ layers, name: 'Test', duration: 4 })
function render(t: number, ...rows: Layer[]) {
  const config = parseConfig(cfg(...rows))
  const { points, layers } = compile(layout, config)
  const program = timeline(layout, config)!
  return rust.renderTimed(points, layers, t, 0, 0, controls(program, t, 0, 0))
}
test('Static palette interpolates per LED, respects flow and preserves target masks', () => {
  assert.deepEqual(render(0, layer), [0xff0000, 0x808000, 0x00ff00, 0x008080])
  assert.deepEqual(render(0.25, { ...layer, flow: true }), [0x008080, 0xff0000, 0x808000, 0x00ff00])
  assert.deepEqual(render(0, { ...layer, target: 'cables' }), [0, 0, 0x00ff00, 0x008080])
  assert.deepEqual(render(0, { ...layer, direction: 180 }), [0x0000ff, 0x008080, 0x00ff00, 0x808000])
})
test('Custom Relay samples the reversed cable before the fans', () => {
  const l: Layer = { ...layer, path: 'relay', relay: [{ id: 'b', reverse: true }] }
  assert.deepEqual(render(0, l), [0x00ff00, 0x008080, 0x808000, 0xff0000])
})
test('Different stop counts interpolate between snapshots and survive export and seeking', () => {
  const k = { at: 1, colorA: '#000000', colorB: '#ffffff', opacity: 1, speed: 1, gradient: [] }
  const l = { ...layer, track: { ...emptyTrack(), keys: [k] } }
  assert.deepEqual(parsePack(JSON.parse(collectionFile('Test', [cfg(l)]))).scenes[0], cfg(l))
  const mid = render(2, l)
  assert.equal(mid[2], 0x40c040)
  assert.equal(render(4, l)[2], 0x808080)
  assert.deepEqual(render(2, l), mid)
  assert.equal(render(0, l)[2], 0x00ff00)
})
test('Layer blend, key-only palettes and solo stay independent', () => {
  const base = { ...makeLayer('static'), colorA: '#0000ff' }
  assert.equal(render(0, base, { ...layer, blend: 'add' })[0], 0xff00ff)
  assert.equal(render(0, base, { ...layer, solo: true })[0], 0xff0000)
  const k = { at: 0.5, colorA: '#000000', colorB: '#ffffff', opacity: 1, speed: 1, gradient }
  assert.equal(render(2, { ...base, track: { ...emptyTrack(), keys: [k] } })[2], 0x00ff00)
  assert.equal(timeline(layout, cfg(base)), undefined)
})
test('Invalid stops and flow are rejected at scene and keyframe boundaries', () => {
  for (const invalid of [
    null,
    {},
    [...gradient, ...gradient],
    [{ at: 1, color: '#123456' }],
    [{ at: 0.3, color: 'bad' }],
    Array.from({ length: 11 }, (_, i) => ({ at: (i + 1) / 12, color: '#ffee00' })),
  ]) {
    assert.throws(() => parseConfig({ ...cfg(layer), layers: [{ ...layer, gradient: invalid }] }))
    assert.throws(() =>
      parseConfig({
        ...cfg(layer),
        layers: [
          { ...layer, track: { ...emptyTrack(), keys: [{ ...layer, at: 0.4, gradient: invalid }] } },
        ],
      }),
    )
  }
  assert.throws(() => parseConfig({ ...cfg(layer), layers: [{ ...layer, flow: 1 }] }))
})
