import { effectIds, type StudioConfig, type LightPoint } from './studio'
export const capacities = [60, 20, 120, 20, 60]
const rgb = (v: string) => Number.parseInt(v.slice(1), 16)
export function parseLayout(layout: unknown): LightPoint[] {
  if (!Array.isArray(layout) || layout.length > 280) throw Error('Kích thước sơ đồ không hợp lệ')
  const used = new Set<number>()
  const out = layout.map((p: LightPoint) => {
    const address = p?.port * 128 + p?.index
    if (
      !p ||
      !Number.isInteger(p.port) ||
      !capacities[p.port] ||
      !Number.isInteger(p.index) ||
      p.index < 0 ||
      p.index >= capacities[p.port] ||
      used.has(address) ||
      ![p.x, p.y, p.local].every((n) => Number.isFinite(n) && Math.abs(n) < 1e6) ||
      p.local < 0 ||
      p.local > 1 ||
      !Number.isInteger(p.ink) ||
      p.ink < -1 ||
      p.ink > 0xffffff ||
      !Array.isArray(p.targets) ||
      p.targets.length > 4096 ||
      !p.targets.every((t) => typeof t === 'string' && t.length <= 100)
    )
      throw Error('Điểm LED không hợp lệ')
    used.add(address)
    return p
  })
  return out.sort((a, b) => a.port - b.port || a.index - b.index)
}
export function compile(layout: LightPoint[], config: StudioConfig) {
  const points: number[] = [],
    layers: number[] = []
  const solo = config.layers.some((l) => l.solo && l.enabled)
  for (const [i, p] of layout.entries()) points.push(p.x, p.y, p.local, i / layout.length, p.ink)
  // Keep an all-black placeholder for an empty layout or when all layers are hidden.
  if (!points.length) points.push(0, 0, 0, 0, -1)
  // Keep output in port order. Only the animation coordinates change.
  for (const l of config.layers) {
    if (!l.enabled || (solo && !l.solo)) continue
    layers.push(
      effectIds.indexOf(l.effect),
      rgb(l.colorA),
      rgb(l.colorB),
      l.speed,
      l.direction,
      l.opacity,
      ['normal', 'add', 'screen'].indexOf(l.blend),
      l.width,
      l.scale,
      l.path === 'relay' ? 2 : l.path === 'global' ? 1 : 0,
    )
    const active = layout.map((p) => l.target === 'all' || p.targets.includes(l.target))
    if (l.path === 'relay') {
      const order = layout
        .map((p, i) => ({ i, cable: p.targets.includes('cables') }))
        .filter((p) => active[p.i])
      order.sort((a, b) => Number(a.cable) - Number(b.cable))
      const route = layout.map(() => 0)
      order.forEach(({ i }, rank) => {
        route[i] = 1 + rank / order.length
      })
      layers.push(...route)
    } else layers.push(...active.map(Number))
    if (!layout.length) layers.push(0)
  }
  if (!layers.length) layers.push(0, 0, 0, 1, 0, 1, 0, 0.5, 1, 0, ...Array(points.length / 5).fill(0))
  return { points, layers, duration: config.duration }
}
export function unpack(layout: LightPoint[], rgb: number[]) {
  const frame = capacities.map((n) => Array<number>(n).fill(0))
  for (const [i, p] of layout.entries()) frame[p.port][p.index] = rgb[i] ?? 0
  return frame
}
