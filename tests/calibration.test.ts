import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  initial,
  route,
  upsert,
  append,
  makeFan,
  blank,
  sequence,
  reorder,
  dots,
  project,
  count,
  sourceDot,
  channel,
  free,
  model,
  syncBranches,
  copies,
} from '../apps/hub/src/editor/model'
import { steps, probeFrame } from '../apps/hub/src/editor/probe'
import { readTemplate, writeTemplate, maxFile } from '../apps/hub/src/editor/templateFile'

test('arbitrary permutations follow shared zones and preserve independent keys', () => {
  const base = blank()
  base.zones[3].link = base.zones[0].id
  base.zones[3].reverse = true
  const t = reorder(base, 0, 11)
  assert.equal(count(t), 18)
  assert.deepEqual(
    dots(t)
      .filter((d) => d.address === 11)
      .map((d) => d.i),
    [0, 7],
  )
  assert.equal(steps(t, false).length, 18)
  assert.deepEqual(steps(t, true)[0].addresses, [0, 1, 2, 3, 4, 5, 6, 11])
  assert.equal(sequence(base)[0], sequence(t)[11])
  t.zones[0].n = 5
  const unique = new Set(dots(t).map((d) => d.address))
  assert.deepEqual(
    [...unique].sort((a, b) => a - b),
    Array.from({ length: 15 }, (_, i) => i),
  )
})

test('routing respects selection order and rejects overlaps and overflows atomically', () => {
  const s = initial(),
    ids = s.fans.slice(0, 3).map((f) => f.id)
  const result = route(s, [ids[1], ids[0], ids[2]], 'series', 0, 0)
  assert.deepEqual(
    result.fans.slice(0, 3).map((f) => f.start),
    [20, 0, 40],
  )
  assert.throws(() => route(s, ids, 'series', 0, 1))
  assert.throws(() => route(s, ids, 'mirror', 1, 0))
  assert.throws(() => route(s, [ids[0], ids[0]], 'parallel', 0, 0))
  assert.throws(() => route(s, ids, 'series', 0, -1))
  assert.deepEqual(
    s.fans.slice(0, 3).map((f) => f.start),
    [0, 20, 40],
  )
})

test('parallel and mirror use a single source, allow reuse of freed addresses and isolate virtual ports', () => {
  for (const mode of ['parallel', 'mirror'] as const) {
    const s = initial(),
      ids = s.fans.slice(0, 3).map((f) => f.id)
    const linked = route(s, ids, mode, 0, 0)
    const [a, b] = linked.fans
    const addr = mode === 'parallel' ? 0 : 19
    assert.equal(channel(linked, b, 0), addr)
    const { owner, dot } = sourceDot(linked, b, dots(model(linked, b))[0])
    assert.equal(owner, a)
    owner.ink[dot.key] = '#ee1122'
    b.ink[dot.key] = '#0000ff'
    const frame = project(linked, 0)
    assert.equal(frame[0][addr], 0xee1122)
    assert.ok(frame[0].slice(20).every((c) => !c))
    assert.ok(free(linked, a, 0, 0))
    assert.equal(append(linked, [makeFan(a.model, 0, 0)]).fans.at(-1)?.start, 20)
    assert.equal(copies([b], 0, 0)[0].source, undefined)
    assert.throws(() => route(linked, [a.id], 'series', 0, 20))
    const one = probeFrame(linked, b, [0])
    assert.equal(one[0][addr], 0x40ffd9)
    assert.equal(one.flat().filter(Boolean).length, 1)
    assert.equal(probeFrame(linked, b, [1], false).flat().filter(Boolean).length, 0)
    assert.throws(() => probeFrame(linked, b, [20]))
    const reset = route(linked, ids, 'series', 0, 0)
    assert.ok(reset.fans.every((f) => !f.source && !f.mirrored))
  }
})

test('lost or incompatible sources detach followers without writing over other mappings', () => {
  const s = initial()
  const t = blank()
  const extra = append(upsert(s, t), [makeFan(t.id, 0, 0)])
  const pair = [extra.fans[0].id, extra.fans.at(-1)!.id]
  const linked = route(extra, pair, 'parallel', 0, 0)
  const changed = blank(t.id)
  changed.zones[0].n = 9
  const out = upsert(linked, changed)
  assert.equal(out.fans.at(-1)?.port, -1)
  assert.equal(out.fans.at(-1)?.source, undefined)
  assert.throws(() => route(out, pair, 'mirror', 0, 0))
  assert.equal(syncBranches({ ...linked, fans: linked.fans.slice(1) }).fans.at(-1)?.port, -1)
})

test('JSON round trip preserves paths, region links and calibration but generates fresh ids', () => {
  const t = blank()
  t.zones.push({
    id: 'path',
    kind: 'custom',
    side: -1,
    n: 4,
    path: [
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ],
    on: true,
    reverse: true,
  })
  t.zones[0].link = 'path'
  const ordered = reorder(t, 0, 6)
  const raw = writeTemplate(ordered)
  const result = readTemplate(raw)
  assert.notEqual(result.id, t.id)
  assert.deepEqual(dots(result), dots(ordered))
  assert.equal(JSON.parse(raw).id, undefined)
})

test('JSON validation blocks malformed, oversized, cyclic and invalid calibration data', () => {
  const raw = writeTemplate(reorder(blank(), 0, 2))
  for (const invalid of ['{}', 'null', 'x', 'x'.repeat(maxFile + 1)])
    assert.throws(() => readTemplate(invalid))
  for (const mutation of [
    (v: any) => (v.version = 2),
    (v: any) => (v.zones[0].n = 0),
    (v: any) => (v.zones[0].link = v.zones[0].id),
    (v: any) => (v.zones[0].link = 'missing'),
    (v: any) => v.zones.push(v.zones[0]),
    (v: any) => (v.order[0] = v.order[1]),
    (v: any) =>
      v.zones.push({
        id: 'path',
        kind: 'custom',
        side: -1,
        n: 2,
        path: [
          { x: 1, y: 2 },
          { x: 105, y: 4 },
        ],
        on: true,
        reverse: true,
      }),
  ]) {
    const file = JSON.parse(raw)
    mutation(file)
    assert.throws(() => readTemplate(JSON.stringify(file)))
  }
})
