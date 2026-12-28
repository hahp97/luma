import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseRoute, bindRoute, type RouteItem } from '../packages/device-sdk/src/routeFile'
const steps: RouteItem[] = [
  { id: 'b', reverse: true, name: 'Dây 2', kind: 'wire', leds: 20 },
  { id: 'a', reverse: false, name: 'Quạt 1', kind: 'fan', leds: 16 },
]
const file = parseRoute({ format: 'luma.relay', version: 1, name: ' Comet ', steps })
test('Named routes retain only validated, portable lighting data', () => {
  assert.equal(file.name, 'Comet')
  assert.deepEqual(parseRoute(JSON.parse(JSON.stringify(file))), file)
  assert.deepEqual(parseRoute({ ...file, steps: steps.map((s) => ({ ...s, port: 4, ink: {} })) }), file)
  for (const invalid of [
    null,
    {},
    { ...file, version: 2 },
    { ...file, steps: [] },
    { ...file, name: ' ' },
    { ...file, steps: [steps[0], steps[0]] },
    ...[{ leds: -1 }, { leds: 281 }, { kind: 'card' }, { reverse: 'true' }, { id: '' }].map((v) => ({
      ...file,
      steps: [{ ...steps[0], ...v }],
    })),
  ])
    assert.throws(() => parseRoute(invalid))
})
test('Matching preserves saved direction and appends other devices without changing them', () => {
  const current = [
    steps[1],
    { ...steps[0], id: 'c', reverse: false, leds: 48 },
    { ...steps[1], id: 'd', reverse: true },
  ]
  const plan = bindRoute(file, current, new Map([['b', 'c']]))
  assert.deepEqual(plan, {
    matched: 2,
    extra: 1,
    resized: 1,
    steps: [
      { id: 'c', reverse: true },
      { id: 'a', reverse: false },
      { id: 'd', reverse: true },
    ],
  })
  assert.equal(current[1].reverse, false)
  assert.equal(bindRoute(file, current, new Map([['b', 'a']])).matched, 1)
  assert.equal(bindRoute(file, [], new Map()).matched, 0)
  assert.equal(bindRoute(file, steps, new Map([['a', '']])).matched, 1)
})
test('A device cannot occupy two mapped positions', () => {
  const two = parseRoute({ ...file, steps: [steps[0], { ...steps[0], id: 'c' }] })
  assert.throws(() => bindRoute(two, steps, new Map([['c', 'b']])))
})
