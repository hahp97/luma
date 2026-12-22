export type Point = { x: number; y: number }
export const sides = ['Trên', 'Phải', 'Dưới', 'Trái']
export const kinds = {
  hub: 'Vòng quanh trục',
  under: 'Dưới trục',
  outer: 'Vòng ngoài cánh',
  mirror: 'Gương vô cực',
  rail: 'Dải viền',
  custom: 'Dải tự vẽ',
}
export type Kind = keyof typeof kinds
export type Zone = {
  id: string
  kind: Kind
  n: number
  on: boolean
  reverse: boolean
  side: number
  path?: Point[]
  link?: string
}
export type Template = { id: string; name: string; zones: Zone[] }
export type Fan = Point & {
  id: string
  model: string
  group: string
  angle: number
  flip: boolean
  size: number
  port: number
  start: number
  ink: Record<string, string>
}
export type Scene = {
  fans: Fan[]
  templates: Template[]
  effect: 'wave' | 'radial' | 'solid' | 'rgb'
  speed: number
  dir: number
  stops: string[]
}
export const ports = [60, 20, 120, 20, 60]
export const uid = () => crypto.randomUUID().slice(0, 12)
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
export const label = (z: Zone) => kinds[z.kind] + (z.side >= 0 ? ' · ' + sides[z.side] : '')
export function blank(id = uid()): Template {
  const z = (kind: Kind, n: number, on = true, side = -1): Zone => ({
    id: kind + side,
    kind,
    n,
    on,
    side,
    reverse: false,
  })
  return {
    id,
    name: 'Quạt tùy chỉnh',
    zones: [
      z('hub', 8),
      z('under', 8, false),
      z('outer', 20, false),
      ...sides.map((_, i) => z('mirror', 2, true, i)),
      ...sides.map((_, i) => z('rail', 2, i % 2 === 0, i)),
    ],
  }
}
export function addressMap(t: Template) {
  const starts = new Map<string, number>()
  let total = 0
  for (const z of t.zones)
    if (z.on && !z.link) {
      starts.set(z.id, total)
      total += z.n
    }
  return {
    total,
    zones: t.zones
      .filter((z) => z.on)
      .map((z) => ({
        ...z,
        start: starts.get(z.link || z.id)!,
        n: t.zones.find((o) => o.id === z.link)?.n ?? z.n,
      })),
  }
}
export function cleanLinks(t: Template): Template {
  return {
    ...t,
    zones: t.zones.map((z) =>
      z.link && !t.zones.some((a) => a.on && !a.link && a.id === z.link) ? { ...z, link: undefined } : z,
    ),
  }
}
export const count = (t: Template) => addressMap(t).total
export const model = (s: Scene, f: Fan) => s.templates.find((t) => t.id === f.model)!
export function rotate(p: Point, angle: number, flip = false): Point {
  const a = (angle * Math.PI) / 180,
    x = (p.x - 50) * (flip ? -1 : 1),
    y = p.y - 50
  return { x: 50 + x * Math.cos(a) - y * Math.sin(a), y: 50 + x * Math.sin(a) + y * Math.cos(a) }
}
function onPath(path: Point[], t: number) {
  const lengths = path.map((p, i) => (i ? Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y) : 0))
  let d = t * lengths.reduce((a, b) => a + b, 0)
  for (let i = 1; i < path.length; i++) {
    if (d <= lengths[i] && lengths[i] > 0) {
      const r = d / lengths[i],
        a = path[i - 1],
        b = path[i]
      return { x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r }
    }
    d -= lengths[i]
  }
  return path[path.length - 1]
}
export function dots(t: Template) {
  return addressMap(t).zones.flatMap((z) =>
    Array.from({ length: z.n }, (_, i) => {
      const r = (i + 0.5) / z.n,
        a = (i * Math.PI * 2) / z.n
      const radius = z.kind === 'hub' ? 15.7 : z.kind === 'under' ? 21 : 40.5
      const p =
        z.side >= 0
          ? rotate({ x: 15 + 70 * r, y: z.kind === 'rail' ? 4.25 : 1.25 }, 90 * z.side)
          : z.path
            ? onPath(z.path, z.n === 1 ? 0.5 : i / (z.n - 1))
            : { x: 50 + radius * Math.sin(a), y: 50 - radius * Math.cos(a) }
      const local = z.reverse ? z.n - 1 - i : i
      return { ...p, z, i, address: z.start + local, key: (z.link || z.id) + ':' + local }
    }),
  )
}
export type Dot = ReturnType<typeof dots>[number]
export function free(s: Scene, f: Fan, port: number, start: number) {
  const n = count(model(s, f))
  if (
    !Number.isInteger(port) ||
    !Number.isInteger(start) ||
    !ports[port] ||
    start < 0 ||
    start + n > ports[port]
  )
    return false
  return s.fans.every(
    (o) =>
      o.id === f.id || o.port !== port || start + n <= o.start || o.start + count(model(s, o)) <= start,
  )
}
export function allocate(s: Scene, f: Fan, preferred = -1): Fan {
  for (const port of new Set([preferred, ...ports.keys()])) {
    if (port < 0) continue
    for (let i = 0; i < ports[port]; i++) if (free(s, f, port, i)) return { ...f, port, start: i }
  }
  return { ...f, port: -1, start: 0 }
}
export function upsert(s: Scene, t: Template) {
  if (count(t) === 0) throw Error('Bật ít nhất một vùng LED.')
  const prev = s.templates.find((a) => a.id === t.id)
  const next = {
    ...s,
    templates: prev ? s.templates.map((a) => (a === prev ? t : a)) : [...s.templates, t],
  }
  // Never silently move existing addresses when editing a linked template.
  next.fans = s.fans.map((f) =>
    f.model === t.id && f.port >= 0 && !free(next, f, f.port, f.start)
      ? { ...f, port: -1, start: 0 }
      : f,
  )
  return next
}
export function append(s: Scene, items: Fan[]) {
  const out = { ...s, fans: [...s.fans] }
  for (const f of items) out.fans.push(allocate(out, f, f.port))
  return out
}
export const makeFan = (model: string, x: number, y: number, group = '', angle = 0, port = -1): Fan => ({
  model,
  x,
  y,
  group,
  id: uid(),
  angle,
  flip: false,
  size: 160,
  port,
  start: 0,
  ink: {},
})
export function initial(): Scene {
  const t = blank('base')
  const base: Scene = {
    templates: [t],
    fans: [],
    effect: 'wave',
    speed: 1,
    dir: 0,
    stops: ['#12ffe1', '#368aff', '#934dff', '#ff45d2'],
  }
  const rows = [0, 1, 2]
  return append(base, [
    ...rows.map((i) => makeFan(t.id, 220 + i * 168, 52, 'top', 0, 0)),
    makeFan(t.id, 30, 281, '', 0, 1),
    ...rows.map((i) => makeFan(t.id, 770, 110 + i * 168, 'side', 90, 2)),
    ...rows.map((i) => makeFan(t.id, 220 + i * 168, 506, 'bottom', 0, 4)),
  ])
}
export function bounds(items: Fan[]) {
  const x = Math.min(...items.map((f) => f.x)),
    y = Math.min(...items.map((f) => f.y))
  const w = Math.max(...items.map((f) => f.x + f.size)) - x,
    h = Math.max(...items.map((f) => f.y + f.size)) - y
  return { x, y, w, h }
}
export function copies(items: Fan[], dx: number, dy: number) {
  const groups = new Map<string, string>()
  return items.map((f) => {
    if (f.group && !groups.has(f.group)) groups.set(f.group, uid())
    return {
      ...f,
      id: uid(),
      group: groups.get(f.group) || '',
      x: f.x + dx,
      y: f.y + dy,
      ink: { ...f.ink },
    }
  })
}
export function world(f: Fan, d: Point) {
  const p = rotate(d, f.angle, f.flip)
  return { x: f.x + (f.size * p.x) / 100, y: f.y + (f.size * p.y) / 100 }
}
export function sample(s: Scene, f: Fan, d: Dot, phase: number) {
  if (f.ink[d.key]) return f.ink[d.key]
  const p = world(f, d),
    a = (s.dir * Math.PI) / 180
  const coord =
    s.effect === 'radial'
      ? Math.hypot(p.x - 480, p.y - 360) / 570
      : ((p.x - 480) * Math.cos(a) + (p.y - 360) * Math.sin(a)) / 880 + 0.5
  const t = s.effect === 'solid' ? 0 : 1 - Math.abs(1 - ((((coord - phase) % 2) + 2) % 2))
  const idx = Math.min(2, Math.floor(3 * t)),
    u = t * 3 - idx
  const l = parseInt(s.stops[idx].slice(1), 16),
    r = parseInt(s.stops[idx + 1].slice(1), 16)
  return (
    '#' +
    [16, 8, 0]
      .map((k) =>
        Math.round(((l >> k) & 255) * (1 - u) + ((r >> k) & 255) * u)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
export function project(s: Scene, phase: number) {
  const frame = ports.map((n) => Array(n).fill(0) as number[])
  for (const f of s.fans) {
    if (f.port < 0) continue
    const seen = new Set<number>()
    for (const d of dots(model(s, f))) {
      if (seen.has(d.address)) continue
      seen.add(d.address)
      frame[f.port][f.start + d.address] = parseInt(sample(s, f, d, phase).slice(1), 16)
    }
  }
  return frame
}
