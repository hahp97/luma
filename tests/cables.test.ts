import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  gpuCable,
  cable,
  dots,
  count,
  initial,
  append,
  makeFan,
  upsert,
} from '../apps/hub/src/editor/model'
import { studioLayout } from '../apps/hub/src/editor/layout'
import { writeTemplate, readTemplate } from '../apps/hub/src/editor/templateFile'
import { preflight } from '../services/runtime/src/preflight'
import { presets } from '../packages/device-sdk/src/studio'
import { compile, parseLayout } from '../packages/device-sdk/src/compile'
import { createRequire } from 'node:module'
const render = createRequire(import.meta.url)('../services/runtime/luma.node').renderScene
test('Preflight runs independently and passes each offline fixture', () => {
  const results = preflight()
  assert.equal(results.length, 7)
  assert.deepEqual(
    results.filter((r) => !r.ok),
    [],
  )
  assert.deepEqual(preflight(), results)
})
test('Cables retain wiring across export and reject inconsistent geometry', () => {
  for (const wiring of ['forward', 'snake', 'parallel'] as const) {
    const t = cable({ ...cable().cable!, wiring })
    const raw = writeTemplate(t)
    const imported = readTemplate(raw)
    assert.deepEqual(dots(imported), dots(t))
    assert.equal(count(t), wiring === 'parallel' ? 15 : 60)
    assert.equal(dots(t)[15].address, wiring === 'parallel' ? 0 : wiring === 'snake' ? 29 : 15)
    const bad = JSON.parse(raw)
    bad.cable.leds++
    assert.throws(() => readTemplate(JSON.stringify(bad)))
  }
})
test('Cable layers animate only the new addresses on the stock virtual field', () => {
  const t = cable()
  const scene = append(upsert(initial(), t), [makeFan(t.id, 200, 250)])
  const layout = parseLayout(studioLayout(scene))
  const selected = layout.filter((p) => p.targets.includes('cables'))
  assert.equal(selected.length, 60)
  assert.notEqual(selected[0].local, selected[15].local)
  for (const config of presets.slice(-4)) {
    const { points, layers } = compile(layout, config)
    const a: number[] = render(points, layers, 0, 0, 0),
      b: number[] = render(points, layers, 0.32, 0, 0)
    assert.ok(
      a.some((c, i) => c !== b[i]),
      config.name,
    )
    layout.forEach((p, i) => {
      if (!p.targets.includes('cables')) assert.equal(a[i] | b[i], 0)
    })
  }
})

test('Main and VGA power covers plus ten fans fit the five virtual ports exactly', () => {
  let scene = initial()
  for (const t of [cable(), gpuCable()]) {
    assert.deepEqual(dots(readTemplate(writeTemplate(t))), dots(t))
    scene = append(upsert(scene, t), [makeFan(t.id, 0, 0)])
  }
  const layout = parseLayout(studioLayout(scene))
  assert.equal(layout.length, 280)
  assert.equal(layout.filter((p) => p.targets.includes('cables')).length, 80)
})
test('VGA cover has two independent ten-LED lanes', () => {
  const t = gpuCable()
  assert.equal(count(t), 20)
  assert.equal(dots(t)[10].address, 10)
  assert.equal(t.cable?.lanes, 2)
})
