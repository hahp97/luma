import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { parsePack, collectionFile } from '../packages/device-sdk/src/pack'
import { presets, effectIds } from '../packages/device-sdk/src/studio'
import { renderSample } from '../services/runtime/src/sample'
const render = createRequire(import.meta.url)('../services/runtime/luma.node').renderScene

test('Collection metadata and effects survive export and strict import', () => {
  const raw = JSON.parse(collectionFile(' Huy ', presets.slice(12, 28)))
  const { author, scenes } = parsePack(raw)
  assert.equal(author, 'Huy')
  assert.deepEqual(scenes, presets.slice(12, 28))
  for (const data of [
    null,
    { ...raw, version: 0 },
    { ...raw, scenes: [] },
    { ...raw, scenes: presets },
    { ...raw, scenes: [...raw.scenes, raw.scenes[0]] },
    { ...raw, scenes: [...raw.scenes, {}] },
  ])
    assert.throws(() => parsePack(data))
})
test('Four-second previews use the native engine for all built-in scenes', () => {
  assert.equal(presets.length, 53)
  assert.equal(new Set(presets.map((s) => s.name)).size, 53)
  assert.equal(effectIds.length, 25)
  for (const [i, p] of presets.entries()) {
    const rgb = renderSample(i, render)
    assert.equal(rgb.length, 24 * 480)
    assert.ok(rgb.some(Boolean), p.name)
    assert.ok(rgb.every((c) => c <= 0xffffff))
    if (p.name !== 'Jade Solid')
      assert.ok(
        rgb.some((c, k) => c !== rgb[k % 24]),
        p.name,
      )
  }
  assert.throws(() => renderSample(-1, render))
})
