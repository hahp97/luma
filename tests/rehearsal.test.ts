import test from 'node:test'
import assert from 'node:assert/strict'
import { initialDrill, output, rehearse } from '../apps/monitor/src/drill'

test('offline rehearsal blocks unverified devices and competing owners', () => {
  for (const scenario of ['ambiguous', 'unknown', 'vendor', 'unlocked'] as const) {
    const candidate = rehearse(rehearse(initialDrill, scenario), 'next')
    assert.equal(
      candidate.stage,
      scenario === 'vendor' || scenario === 'unlocked' ? 'identified' : 'blocked',
    )
    const blocked = rehearse(candidate, 'next')
    assert.equal(blocked.stage, 'blocked')
    assert.equal(output(blocked.stage).held, false)
    assert.equal(output(blocked.stage).bytes, 0)
    assert.equal(rehearse(blocked, 'next'), blocked)
  }
})
test('claim has zero writes, then one dim static frame precedes each streaming tier', () => {
  let state = initialDrill
  for (const [stage, frames] of [
    ['identified', 0],
    ['claimed', 0],
    ['static', 1],
    ['12', 12],
    ['18', 18],
    ['24', 24],
  ] as const) {
    state = rehearse(state, 'next')
    assert.equal(state.stage, stage)
    const stats = output(state.stage)
    assert.equal(stats.frames, frames)
    assert.equal(stats.bytes, 849 * frames)
    assert.equal(stats.held, stage !== 'identified')
    assert.equal(rehearse(state, 'vendor'), state)
    if (stats.held) {
      for (const action of ['stop', 'loss'] as const) {
        const end = rehearse(state, action)
        assert.equal(end.stage, action === 'loss' ? 'lost' : 'stopped')
        assert.deepEqual(output(end.stage), { fps: 0, frames: 0, bytes: 0, held: false })
        assert.equal(rehearse(end, 'next'), end)
        assert.deepEqual(rehearse(end, 'reset'), initialDrill)
      }
    }
  }
  assert.equal(rehearse(state, 'next'), state)
})
