// The order here is part of the native renderScene ABI.
export const effectNames = {
  static: 'Màu tĩnh',
  wave: 'Sóng màu',
  breathing: 'Nhịp thở',
  meteor: 'Sao băng',
  ripple: 'Gợn sóng',
  fire: 'Lửa',
  audio: 'Nhạc · mô phỏng',
  ambient: 'Màn hình · mô phỏng',
  chase: 'Đuổi màu',
  dual: 'Đuổi đôi',
  aurora: 'Cực quang',
  scanner: 'Quét hai chiều',
  sparkle: 'Lấp lánh',
  rainbow: 'Cầu vồng',
}
export type Effect = keyof typeof effectNames
export const effectIds = Object.keys(effectNames) as Effect[]
export type Layer = {
  id: string
  name: string
  effect: Effect
  colorA: string
  colorB: string
  speed: number
  direction: number
  opacity: number
  blend: 'normal' | 'add' | 'screen'
  width: number
  scale: number
  path: 'fan' | 'global'
  target: string
  enabled: boolean
  solo: boolean
}
export type StudioConfig = { name: string; layers: Layer[]; duration: number }
export const actions = ['play', 'pause', 'stop', 'seek', 'boot', 'shutdown', 'sleep', 'wake'] as const
export type Transport = (typeof actions)[number]
export type Playback = {
  playing: boolean
  active: boolean
  time: number
  event: 'normal' | 'boot' | 'shutdown' | 'sleep' | 'wake' | 'off'
  progress: number
  fps: number
}
export type StudioState = Playback & { config: StudioConfig; overlay?: boolean }
export function makeLayer(effect: Effect = 'chase'): Layer {
  return {
    id: crypto.randomUUID(),
    name: effectNames[effect],
    effect,
    colorA: '#22f5ea',
    colorB: '#803cff',
    speed: 1,
    direction: 0,
    opacity: 1,
    blend: 'normal',
    width: 0.22,
    scale: 1,
    path: 'fan',
    target: 'all',
    enabled: true,
    solo: false,
  }
}
function preset(name: string, ...rows: [Effect, string, string, Partial<Layer>?][]): StudioConfig {
  return {
    name,
    duration: 20,
    layers: rows.map(([effect, colorA, colorB, extra], i) => ({
      ...makeLayer(effect),
      id: effect + '-' + i,
      colorA,
      colorB,
      ...extra,
    })),
  }
}
export const presets = [
  preset(
    'Neon Circuit',
    ['wave', '#100536', '#052e46', { speed: 0.45 }],
    ['dual', '#21ffdf', '#a15fff', { width: 0.24, blend: 'screen', speed: 1.25 }],
  ),
  preset(
    'Hyperdrive',
    ['chase', '#56efff', '#161447', { path: 'global', scale: 5, width: 0.17, speed: 1.4 }],
    ['meteor', '#f5faff', '#4743eb', { path: 'global', width: 0.22, blend: 'add', opacity: 0.72 }],
  ),
  preset('Tokyo Drift', ['dual', '#ff295c', '#3df5ff', { speed: 1.45, scale: 2, width: 0.26 }]),
  preset(
    'Polar Night',
    ['aurora', '#29ffc4', '#6a38ff', { speed: 0.55 }],
    ['sparkle', '#ffffff', '#85caff', { opacity: 0.55, blend: 'screen', speed: 0.65 }],
  ),
  preset('Redline', ['scanner', '#ff1238', '#290215', { speed: 1.1, path: 'global', width: 0.15 }]),
  preset(
    'Solar Flare',
    ['fire', '#ff2c08', '#ffe080', { speed: 1.2 }],
    ['sparkle', '#fff2a0', '#ff7d18', { opacity: 0.32, blend: 'add' }],
  ),
  preset('Ghost White', ['breathing', '#eefaff', '#1d2845', { speed: 0.55 }]),
  preset('Prism', ['rainbow', '#ff004c', '#08ffff', { speed: 0.65, path: 'global', scale: 2 }]),
  preset(
    'Deep Space',
    ['static', '#090329', '#092454'],
    ['meteor', '#f5edff', '#8549ff', { width: 0.35, blend: 'add' }],
  ),
  preset('Tidal Pulse', ['ripple', '#00e4ff', '#34136d', { scale: 1.5 }]),
  preset('Bass Drop', ['audio', '#e435ff', '#15f3ff']),
  preset('Afterglow', ['ambient', '#ff6a32', '#6327fb']),
]
function valid(ok: unknown): asserts ok {
  if (!ok) throw Error('Cấu hình Studio không hợp lệ.')
}
function range(v: unknown, min: number, max: number): number {
  valid(typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max)
  return v
}
function title(v: unknown) {
  valid(typeof v === 'string' && v.length > 0 && v.length <= 128)
  return v
}
export function parseConfig(input: unknown): StudioConfig {
  const s = input as StudioConfig
  valid(s && Array.isArray(s.layers) && s.layers.length >= 1 && s.layers.length <= 16)
  const ids = new Set<string>()
  const layers = s.layers.map((l) => {
    valid(l && effectIds.includes(l.effect) && !ids.has(l.id))
    ids.add(title(l.id))
    valid([l.colorA, l.colorB].every((v) => typeof v === 'string' && /^#[a-f\d]{6}$/i.test(v)))
    valid(
      typeof l.enabled === 'boolean' &&
        typeof l.solo === 'boolean' &&
        ['normal', 'add', 'screen'].includes(l.blend) &&
        ['fan', 'global'].includes(l.path),
    )
    valid(
      typeof l.target === 'string' &&
        /^(all|(fan|group|zone):[a-zA-Z0-9_-]{1,80}|led:[a-zA-Z0-9_-]{1,80}:\d{1,4})$/.test(l.target),
    )
    return {
      id: l.id,
      name: title(l.name),
      effect: l.effect,
      colorA: l.colorA,
      colorB: l.colorB,
      speed: range(l.speed, 0.1, 5),
      direction: range(l.direction, -360, 360),
      opacity: range(l.opacity, 0, 1),
      blend: l.blend,
      width: range(l.width, 0.02, 1),
      scale: range(l.scale, 0.25, 10),
      path: l.path,
      target: l.target,
      enabled: l.enabled,
      solo: l.solo,
    }
  })
  return { name: title(s.name), duration: range(s.duration, 2, 120), layers }
}
export type LightPoint = {
  port: number
  index: number
  x: number
  y: number
  local: number
  ink: number
  targets: string[]
}
