import { compile } from '../../../packages/device-sdk/src/compile'
import { presets } from '../../../packages/device-sdk/src/studio'

const ring = Array.from({ length: 24 }, (_, index) => {
  const local = index / 24,
    t = local * 2 * Math.PI
  return {
    port: 0,
    index,
    x: 0.5 + 0.44 * Math.sin(t),
    y: 0.5 - 0.44 * Math.cos(t),
    ink: -1,
    local,
    targets: ['cables'],
  }
})
// Shared time samples keep both sides aligned without changing live playback.
export function renderSample(
  id: number,
  render: (p: number[], l: number[], t: number, event: number, progress: number) => number[],
) {
  if (!Number.isInteger(id) || !presets[id]) throw Error('Unknown preset')
  const { points, layers } = compile(
    presets[id].layers.some((l) => l.path === 'relay')
      ? ring.map((p, i) => (i < 12 ? { ...p, targets: [] } : p))
      : ring,
    presets[id],
  )
  const frames = new Uint32Array(24 * 480)
  for (let i = 0; i < 480; i++) frames.set(render(points, layers, i / 120, 0, 0), 24 * i)
  return frames
}
