import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeLinks, editLink, shouldApply } from '../apps/display/src/sceneLinkModel'

test('Scene links round-trip saved titles, support unlink and never mutate previous state', () => {
  const empty = decodeLinks(null)
  const first = editLink(empty, '__proto__', 'Midnight')
  const second = editLink(first, '  Đêm  ', ' Wonder Vision ')
  assert.equal(empty.size, 0)
  assert.equal(first.size, 1)
  assert.deepEqual(decodeLinks(JSON.stringify([...second])), second)
  assert.equal(second.get('Đêm'), 'Wonder Vision')
  assert.equal(editLink(second, 'Đêm', 'Day').get('Đêm'), 'Day')
  assert.deepEqual(editLink(second, 'Đêm', null), first)
})
test('Malformed links fail closed and oversized titles or libraries cannot be saved', () => {
  for (const value of [
    {},
    ['x'],
    [[' ', 'x']],
    [
      ['x', 'p'],
      [' x ', 'q'],
    ],
    [['A', null]],
    [['B', 'p'.repeat(37)]],
    [['B', 'C', 0]],
  ])
    assert.throws(() => decodeLinks(JSON.stringify(value)))
  assert.throws(() => decodeLinks('{'))
  const full = new Map(Array.from({ length: 128 }, (_, i) => [String(i), 'A'] as const))
  assert.throws(() => editLink(full, 'New', 'Test'))
  assert.throws(() => editLink(new Map(), 'N'.repeat(129), 'Test'))
  assert.equal(editLink(full, '1', 'B').get('1'), 'B')
})
test('Linked LCD applies on mount, scene/profile change or playback start, never every frame or pause', () => {
  const cue = { scene: 'Night', profile: 'clock', playing: true }
  assert.ok(shouldApply(null, cue))
  assert.ok(!shouldApply(cue, { ...cue }))
  assert.ok(!shouldApply(cue, { ...cue, playing: false }))
  assert.ok(shouldApply({ ...cue, playing: false }, cue))
  assert.ok(shouldApply(cue, { ...cue, scene: 'Day' }))
  assert.ok(shouldApply(cue, { ...cue, profile: 'video' }))
  assert.ok(!shouldApply(cue, { ...cue, profile: '' }))
  assert.ok(!shouldApply(cue, { ...cue, scene: '' }))
})
