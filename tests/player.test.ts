import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import type { Playback } from '../packages/device-sdk/src/studio'
import { Player } from '../services/runtime/src/player'

const runtime = new URL('../services/runtime/', import.meta.url)
const native = fileURLToPath(new URL('luma.node', runtime))
const worker = fileURLToPath(new URL('dist/effectWorker.cjs', runtime))
const points = [0.5, 0.5, 0.5, 0.5, -1]
const solid = (color: number) => [0, color, color, 1, 0, 1, 0, 0.2, 1, 0, 1]
type Frame = { rgb: number[]; state: Playback }

function fixture() {
  const frames: Frame[] = []
  const player = new Player(native, (rgb, state) => frames.push({ rgb, state }), worker)
  player.configure(points, solid(0x123456), 12)
  async function frame(match: (frame: Frame) => boolean) {
    const start = performance.now()
    while (performance.now() - start < 5500) {
      const frame = frames.slice().reverse().find(match)
      if (frame) return frame
      await wait(10)
    }
    assert.fail('No matching worker frame. Last state ' + JSON.stringify(frames.at(-1)?.state))
  }
  return { frames, player, frame }
}

test('worker coalesces configuration changes and stops rendering when paused or stopped', async () => {
  const { player, frames, frame } = fixture()
  try {
    player.activate()
    await frame(({ state }) => state.playing && state.time > 0.03)
    player.transport('seek', 3)
    await frame(({ state }) => !state.playing && state.time === 3)
    frames.length = 0
    player.configure(points, solid(0xff0000), 12)
    player.configure(points, solid(0x0000ff), 12)
    const blue = await frame(({ rgb }) => rgb[0] === 0x0000ff)
    assert.equal(blue.state.time, 3)
    await wait(100)
    assert.deepEqual(
      frames.map(({ rgb }) => rgb),
      [[0x0000ff]],
    )
    player.transport('play')
    player.transport('stop')
    const stopped = frames.length
    assert.equal(frames.at(-1)?.state.active, false)
    await wait(100)
    assert.equal(frames.length, stopped)
  } finally {
    player.close()
  }
})

test('simulated shutdown holds the final black frame until wake', async () => {
  const { player, frames, frame } = fixture()
  try {
    player.transport('shutdown')
    await frame(({ state }) => state.event === 'shutdown' && state.progress > 0 && state.progress < 1)
    const off = await frame(({ state }) => state.event === 'off')
    assert.deepEqual(off.rgb, [0])
    assert.equal(off.state.playing, false)
    assert.equal(off.state.active, true)
    const stopped = frames.length
    await wait(150)
    assert.equal(frames.length, stopped)
    player.transport('wake')
    await frame(({ state }) => state.event === 'wake' && state.progress < 1)
  } finally {
    player.close()
  }
})
