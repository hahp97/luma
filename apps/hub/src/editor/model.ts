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
export type CableSpec = {
  span?: number
  handles?: [number, number]
  lanes: number
  leds: number
  bend: number
  wiring: 'forward' | 'snake' | 'parallel'
  cascade: boolean
}

export type Template = {
  cable?: CableSpec
  blades?: number
  frame?: 'square' | 'round' | 'photo'
  core?: number
  id: string
  name: string
  zones: Zone[]
  order?: string[]
}
export type Fan = Point & {
  id: string
  model: string
  group: string
  angle: number
  flip: boolean
  size: number
  port: number
  start: number
  source?: string
  mirrored?: boolean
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
export const label = (z: Zone) =>
  z.id.startsWith('wire-')
    ? 'Dải ' + (Number(z.id.slice(5)) + 1)
    : kinds[z.kind] + (z.side >= 0 ? ' · ' + sides[z.side] : '')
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
export function cableY(s: CableSpec, u: number) {
  if (!s.handles) return s.bend * (4 * u * (1 - u) - 0.5)
  const values = [-s.bend / 2, ...s.handles, -s.bend / 2]
  const k = Math.min(2, Math.floor(u * 3)),
    v = u * 3 - k
  return values[k] + (values[k + 1] - values[k]) * v * v * (3 - 2 * v)
}
export function cable(
  spec: CableSpec = { lanes: 4, leds: 15, bend: -18, wiring: 'forward', cascade: true },
  id = uid(),
  name = 'Meteor · Cover',
): Template {
  const { lanes, leds, bend, wiring, cascade } = spec
  if (
    (spec.span !== undefined && (!Number.isInteger(spec.span) || spec.span < 40 || spec.span > 88)) ||
    (spec.handles !== undefined &&
      (!Array.isArray(spec.handles) ||
        spec.handles.length !== 2 ||
        !spec.handles.every((v) => Number.isInteger(v) && Math.abs(v) <= 20))) ||
    ![lanes, leds, bend].every(Number.isInteger) ||
    lanes < 1 ||
    lanes > 12 ||
    leds < 4 ||
    leds > 60 ||
    Math.abs(bend) > 25 ||
    !['forward', 'snake', 'parallel'].includes(wiring) ||
    typeof cascade !== 'boolean'
  )
    throw Error('Cấu hình dây nguồn không hợp lệ.')
  const t = blank(id)
  for (const z of t.zones) z.on = false
  for (let i = 0; i < lanes; i++) {
    const steps = spec.handles ? 60 : 32
    const path = Array.from({ length: steps + 1 }, (_, j) => {
      const u = j / steps
      return {
        x: 50 + (spec.span ?? 88) * (u - 0.5),
        y: 50 + (i - (lanes - 1) / 2) * 4.5 + cableY(spec, u),
      }
    })
    t.zones.push({
      kind: 'custom',
      side: -1,
      on: true,
      id: 'wire-' + i,
      n: leds,
      path,
      reverse: wiring === 'snake' && i % 2 === 1,
      link: wiring === 'parallel' && i ? 'wire-0' : undefined,
    })
  }
  return {
    ...t,
    name,
    cable: { lanes, leds, bend, wiring, cascade, span: spec.span ?? 88, handles: spec.handles },
  }
}
export function cablePhase(spec: CableSpec, d: Dot) {
  const lane = spec.cascade && spec.wiring !== 'parallel' ? Number(d.z.id.slice(5)) : 0
  return (d.i / d.z.n + lane * 0.137) % 1
}
export function cablePreset(pin: 8 | 16 | 24) {
  if (pin === 8) return gpuCable()
  const t = cable()
  return cable(
    { ...t.cable!, ...(pin === 16 ? { lanes: 3, leds: 16, bend: 14 } : {}) },
    t.id,
    pin === 16 ? 'VGA 16-pin · Cover' : 'Main 24-pin · Cover',
  )
}
export function gpuCable() {
  return cable(
    { lanes: 2, leds: 10, bend: 16, wiring: 'forward', cascade: true },
    uid(),
    'VGA 8-pin · Cover',
  )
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
// Stable keys keep calibration attached to the original strip when its shape changes.
export function sequence(t: Template): string[] {
  const remaining = new Set(
    t.zones
      .filter((z) => z.on && !z.link)
      .flatMap((z) => Array.from({ length: z.n }, (_, i) => z.id + ':' + i)),
  )
  if (!t.order) return Array.from(remaining)
  return [...t.order.filter((k) => remaining.delete(k)), ...remaining]
}
export function reorder(t: Template, from: number, to: number) {
  const order = sequence(t)
  if (!Number.isInteger(from) || !Number.isInteger(to) || !order[from] || !order[to] || from === to)
    return t
  order.splice(to, 0, order.splice(from, 1)[0])
  return { ...t, order }
}
export function dots(t: Template) {
  const positions = t.order ? new Map(sequence(t).map((k, i) => [k, i])) : null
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
      const key = (z.link || z.id) + ':' + local
      return { ...p, z, i, address: positions?.get(key) ?? z.start + local, key }
    }),
  )
}
export type Dot = ReturnType<typeof dots>[number]
export type Wiring = 'series' | 'parallel' | 'mirror'
export const primary = (s: Scene, f: Fan) => (f.source ? s.fans.find((o) => o.id === f.source)! : f)
export const offset = (s: Scene, f: Fan, a: number) => (f.mirrored ? count(model(s, f)) - 1 - a : a)
export const channel = (s: Scene, f: Fan, a: number) => f.start + offset(s, f, a)
export function sourceDot(s: Scene, f: Fan, d: Dot) {
  const owner = primary(s, f)
  if (!f.source && !d.z.link) return { owner, dot: d }
  const a = offset(s, f, d.address)
  return { owner, dot: dots(model(s, owner)).find((o) => !o.z.link && o.address === a)! }
}
export function syncBranches(s: Scene): Scene {
  const roots = new Map(s.fans.filter((f) => !f.source).map((f) => [f.id, f]))
  return {
    ...s,
    fans: s.fans.map((f) => {
      if (!f.source) return f
      const root = roots.get(f.source)
      if (!root || root.port < 0 || count(model(s, root)) !== count(model(s, f)))
        return { ...f, port: -1, start: 0, source: undefined, mirrored: undefined }
      return { ...f, port: root.port, start: root.start }
    }),
  }
}
export function route(s: Scene, ids: string[], mode: Wiring, port: number, start: number): Scene {
  const list = ids.map((id) => s.fans.find((f) => f.id === id)!)
  if (!list.length || list.some((f) => !f) || new Set(ids).size !== ids.length)
    throw Error('Chọn quạt cần gán.')
  if (s.fans.some((f) => f.source && ids.includes(f.source) && !ids.includes(f.id)))
    throw Error('Chọn cả các nhánh dùng chung với quạt nguồn.')
  if (
    mode !== 'series' &&
    (list.length < 2 || list.some((f) => count(model(s, f)) !== count(model(s, list[0]))))
  )
    throw Error('Chọn ít nhất hai quạt có cùng số địa chỉ.')
  const rest = { ...s, fans: s.fans.filter((f) => !ids.includes(f.id)) }
  const changes = new Map<string, Fan>()
  for (const [i, f] of list.entries()) {
    const follower = mode !== 'series' && i > 0
    if (port !== -1 && !free(rest, f, port, start))
      throw Error('Dải địa chỉ bị trùng hoặc vượt sức chứa cổng.')
    changes.set(f.id, {
      ...f,
      port,
      start: port === -1 ? 0 : start,
      source: follower ? list[0].id : undefined,
      mirrored: follower && mode === 'mirror',
    })
    if (mode === 'series') start += count(model(s, f))
  }
  return syncBranches({ ...s, fans: s.fans.map((f) => changes.get(f.id) ?? f) })
}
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
      o.id === f.id ||
      !!o.source ||
      o.port !== port ||
      start + n <= o.start ||
      o.start + count(model(s, o)) <= start,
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
    !f.source && f.model === t.id && f.port >= 0 && !free(next, f, f.port, f.start)
      ? { ...f, port: -1, start: 0 }
      : f,
  )
  return syncBranches(next)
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
      source: undefined,
      mirrored: undefined,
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
    if (f.port < 0 || f.source) continue

    for (const d of dots(model(s, f))) {
      if (d.z.link) continue
      frame[f.port][f.start + d.address] = parseInt(sample(s, f, d, phase).slice(1), 16)
    }
  }
  return frame
}
