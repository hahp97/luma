import { parseGradient, sampleColor, mixRgb, rgb } from './gradient'
import { relaySegments } from './relay'
import type { Layer, LightPoint, StudioConfig } from './studio'
export type Key = Pick<Layer, 'colorA' | 'colorB' | 'opacity' | 'speed' | 'gradient'> & { at: number }
export type Track = {
  delay: number
  stagger: number
  transition: 'fade' | 'wipe' | 'cross'
  event: number
  keys: Key[]
}
export const emptyTrack = (): Track => ({
  delay: 0,
  stagger: 0,
  transition: 'cross',
  event: 0,
  keys: [],
})
export function parseTrack(t: Track): Track {
  const range = (v: number, a: number, b: number) => Number.isFinite(v) && v >= a && v <= b
  if (
    !t ||
    !range(t.delay, 0, 120) ||
    !range(t.stagger, 0, 5) ||
    !Number.isInteger(t.event) ||
    !range(t.event, 0, 4) ||
    !['fade', 'wipe', 'cross'].includes(t.transition) ||
    !Array.isArray(t.keys) ||
    t.keys.length > 32
  )
    throw Error('Invalid timeline')
  let prev = -1
  const keys = t.keys.map(({ at, colorA, colorB, speed, opacity, gradient }) => {
    if (
      !range(at, 0, 1) ||
      at <= prev ||
      !range(speed, 0.1, 5) ||
      !range(opacity, 0, 1) ||
      ![colorA, colorB].every((v) => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v))
    )
      throw Error('Invalid keyframe')
    prev = at
    return {
      at,
      colorA,
      colorB,
      speed,
      opacity,
      ...(gradient === undefined ? {} : { gradient: parseGradient(gradient) }),
    }
  })
  return { delay: t.delay, stagger: t.stagger, transition: t.transition, event: t.event, keys }
}
export function timeline(layout: LightPoint[], config: StudioConfig) {
  const solo = config.layers.some((l) => l.solo && l.enabled)
  const layers = config.layers.filter((l) => l.enabled && (!solo || l.solo))
  if (!layout.length || !layers.some((l) => l.track || l.gradient)) return undefined
  return {
    duration: config.duration,
    local: layout.map((p) => p.local),
    rows: layers.map((l) => {
      const spatial = !!(l.gradient || l.track?.keys.some((k) => k.gradient))
      const positions = spatial
        ? layout.map((p, i) => (l.path === 'global' ? i / layout.length : p.local))
        : undefined
      if (positions && l.path === 'relay') {
        const ids = relaySegments(layout, l).flatMap((s) => s.indices)
        ids.forEach((i, k) => (positions[i] = k / ids.length))
      }
      if (l.path === 'relay' && l.relay?.length) {
        const order = layout.map(() => 0)
        relaySegments(layout, l).forEach((segment, rank) => {
          for (const i of segment.indices) order[i] = rank
        })
        return { l, order, positions }
      }
      const fans = new Map<string, number>()
      const order = layout.map((p) => {
        if (l.target !== 'all' && !p.targets.includes(l.target)) return 0
        const id = p.targets.find((n) => n.startsWith('fan:')) ?? ''
        if (!fans.has(id)) fans.set(id, fans.size)
        return fans.get(id)!
      })
      return { l, order, positions }
    }),
  }
}
export type Program = ReturnType<typeof timeline>
export function controls(
  program: NonNullable<Program>,
  seconds: number,
  event: number,
  progress: number,
) {
  const { duration, rows, local } = program
  const output: number[] = []
  for (const { l, order, positions } of rows) {
    const track = l.track ?? emptyTrack()
    const clock = track.event ? progress * duration : seconds
    const cache = new Map<number, number[]>()
    for (let i = 0; i < local.length; i++) {
      const delay = track.delay + order[i] * track.stagger
      const t = clock - delay
      if (t < 0 || (track.event && track.event !== event)) {
        output.push(0, 0, 0, 0)
        continue
      }
      const key = positions || track.transition === 'wipe' ? i : delay
      const hit = cache.get(key)
      if (hit) {
        output.push(...hit)
        continue
      }
      let end: Key | undefined,
        amount = 0
      let a: Key = {
          gradient: l.gradient,
          at: 0,
          colorA: l.colorA,
          colorB: l.colorB,
          speed: l.speed,
          opacity: l.opacity,
        },
        phase = 0
      let A = rgb(a.colorA),
        B = rgb(a.colorB),
        alpha = a.opacity
      for (const b of track.keys) {
        const span = (b.at - a.at) * duration
        if (t >= b.at * duration) {
          phase += (span * (a.speed + b.speed)) / 2
          a = b
          A = rgb(a.colorA)
          B = rgb(a.colorB)
          alpha = a.opacity
          continue
        }
        const k = (t - a.at * duration) / span
        const blend =
          track.transition === 'wipe'
            ? k >= local[i]
              ? 1
              : 0
            : track.transition === 'fade'
              ? +(k >= 0.5)
              : k
        end = b
        amount = blend
        A = mixRgb(rgb(a.colorA), rgb(b.colorA), blend)
        B = mixRgb(rgb(a.colorB), rgb(b.colorB), blend)
        alpha =
          (a.opacity + (b.opacity - a.opacity) * blend) *
          (track.transition === 'fade' ? Math.abs(2 * k - 1) : 1)
        phase += span * k * (a.speed + ((b.speed - a.speed) * k) / 2)
        a = { ...a, at: t / duration }
        break
      }
      const elapsed = Math.max(0, phase + (t - a.at * duration) * a.speed)
      if (positions) {
        const reversed = Math.cos((l.direction * Math.PI) / 180) < -1e-9
        let u = (reversed ? 1 - positions[i] : positions[i]) * l.scale
        if (l.flow) u -= elapsed
        if (u < 0 || u > 1) u -= Math.floor(u)
        const color = (k: Key) =>
          sampleColor(k.gradient || !l.gradient ? k : { ...k, gradient: l.gradient }, u)
        A = end ? mixRgb(color(a), color(end), amount) : color(a)
      }
      const v = [elapsed, A, B, alpha]
      cache.set(key, v)
      output.push(...v)
    }
  }
  return output
}
