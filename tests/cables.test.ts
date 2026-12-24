import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  gpuCable,
  cablePreset,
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
  for (const config of presets.filter((p) => p.layers[0].target === 'cables')) {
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

test('Cable geometry stays inside the field and does not alter wiring or old templates', () => {
  for (const pin of [8, 16, 24] as const) {
    const t = cablePreset(pin)
    const curved = cable({ ...t.cable!, span: 54, handles: [-20, 20] })
    assert.deepEqual(
      dots(curved).map((d) => d.address),
      dots(t).map((d) => d.address),
    )
    assert.deepEqual(dots(readTemplate(writeTemplate(curved))), dots(curved))
    const old = JSON.parse(writeTemplate(t))
    delete old.cable.span
    assert.deepEqual(dots(readTemplate(JSON.stringify(old))), dots(t))
  }
  const spec = { ...cable().cable!, lanes: 12, leds: 10 }
  const t = cable({ ...spec, span: 40, handles: [20, -20] })
  assert.ok(dots(t).every((d) => d.x >= 0 && d.x <= 100 && d.y >= 0 && d.y <= 100))
  assert.throws(() => cable({ ...spec, span: 39 }))
  assert.throws(() => cable({ ...spec, handles: [0, 21] }))
})
test('Relay crosses from the last fan to the first cable even if their ports interleave', () => {
  const t = cable()
  const layout = parseLayout(studioLayout(append(upsert(initial(), t), [makeFan(t.id, 0, 0)])))
  const cfg = presets.find((p) => p.name === 'Relay Comet')!
  const { points, layers } = compile(layout, cfg)
  const order = layout
    .map((p, i) => ({ p, i }))
    .sort((a, b) => Number(a.p.targets.includes('cables')) - Number(b.p.targets.includes('cables')))
  assert.ok(order[199].i > order[200].i)
  for (const step of [0, 199, 200, 259]) {
    const out: number[] = render(points, layers, (step + 0.001) / 260 / cfg.layers[0].speed, 0, 0)
    assert.equal(out[order[step].i], 0xdbfffa)
  }
  const both = compile(layout, {
    ...cfg,
    layers: [cfg.layers[0], { ...cfg.layers[0], target: 'cables', path: 'global' }],
  })
  assert.deepEqual(both.layers.slice(0, layers.length), layers)
  assert.equal(both.layers.slice(layers.length + 10).filter((n) => n === 1).length, 60)
})
