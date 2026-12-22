import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  initial,
  count,
  dots,
  free,
  model,
  append,
  makeFan,
  upsert,
  project,
  blank,
  world,
  cleanLinks,
  copies,
  ports,
  sample,
} from '../apps/hub/src/editor/model'
test('layout allocates non-overlapping addresses, overflow stays virtual', () => {
  const s = initial()
  assert.equal(s.fans.length, 10)
  assert.equal(count(s.templates[0]), 20)
  const extra = copies(s.fans.slice(0, 5), 25, 50)
  assert.notEqual(s.fans[0].group, extra[0].group)
  const out = append(s, extra)
  for (const f of out.fans.slice(0, 14)) assert.ok(free(out, f, f.port, f.start))
  assert.equal(out.fans.at(-1)?.port, -1)
  assert.equal(free(s, s.fans[1], 0, 0), false)
  assert.equal(free(s, s.fans[1], 0, 41), false)
})
test('mapping follows physical address after flip and rotation', () => {
  const s = initial(),
    f = s.fans[0],
    d = dots(model(s, f))[0]
  const p = world(f, d)
  f.angle = 90
  f.flip = true
  f.x += 100
  assert.notDeepEqual(world(f, d), p)
  f.ink[d.key] = '#FF0080'
  const image = project(s, 0.5)
  assert.equal(image[f.port][f.start + d.address], 0xff0080)
  assert.deepEqual(
    image.map((r) => r.length),
    ports,
  )
  assert.equal(sample(s, f, d, 0.8), '#FF0080')
})
test('shared regions retain source addresses; reverse and custom path are editable', () => {
  const t = blank()
  const source = t.zones[0],
    mirror = t.zones.find((z) => z.kind === 'mirror')!
  mirror.link = source.id
  mirror.reverse = true
  assert.equal(count(t), 18)
  assert.equal(dots(t).find((d) => d.z.id === mirror.id)?.address, 7)
  source.on = false
  assert.equal(cleanLinks(t).zones.find((z) => z.id === mirror.id)?.link, undefined)
  const path = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
  ]
  const row = dots({ ...t, zones: [{ ...source, on: true, kind: 'custom', path, n: 3 }] })
  assert.deepEqual(
    row.map(({ x, y }) => ({ x, y })),
    path,
  )
})
test('linked template changes release conflicting assignments instead of overwriting neighbors', () => {
  const s = initial()
  const t = blank('base')
  t.zones[0].n = 10
  const out = upsert(s, t)
  assert.equal(out.fans[0].port, -1)
  assert.equal(out.fans[0].x, s.fans[0].x)
  assert.equal(s.fans[0].port, 0)
  for (const f of out.fans) if (f.port >= 0) assert.ok(free(out, f, f.port, f.start))
})
