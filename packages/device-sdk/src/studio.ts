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
  sequential: 'Tuần tự',
  cover: 'Phủ màu',
  tide: 'Thủy triều',
  rotate: 'Xoay vòng',
  magnet: 'Nam châm',
  iris: 'Đóng mở',
  tunnel: 'Đường hầm',
  edge: 'Chạy viền',
  rotor: 'Cánh quạt',
  shower: 'Mưa sao băng',
  counter: 'Đuổi ngược chiều',
}
export type Effect = keyof typeof effectNames
export const effectIds = Object.keys(effectNames) as Effect[]
import { parseTrack, type Track } from './timeline'
import type { RelayStep } from './relay'
import { parseGradient, type ColorStop } from './gradient'
export type Layer = {
  gradient?: ColorStop[]
  flow?: boolean
  relay?: RelayStep[]
  track?: Track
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
  path: 'fan' | 'global' | 'relay'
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
  preset(
    'Fan Chase',
    [
      'chase',
      '#ffb74f',
      '#4940ec',
      { speed: 0.75, width: 0.42, direction: 0, scale: 1, opacity: 1, blend: 'normal' },
    ],
    [
      'meteor',
      '#fff7e7',
      '#110039',
      { speed: 0.75, width: 0.18, direction: 0, scale: 1, opacity: 0.88, blend: 'screen' },
    ],
  ),
  preset(
    'Chase Alt',
    [
      'meteor',
      '#37aaff',
      '#201ba1',
      { speed: 0.75, width: 0.62, direction: 0, scale: 1, opacity: 1, blend: 'normal' },
    ],
    [
      'meteor',
      '#ffb548',
      '#2c1000',
      { speed: 0.75, width: 0.56, direction: 180, scale: 1, opacity: 0.98, blend: 'screen' },
    ],
  ),
  preset('Twin Orbit', [
    'dual',
    '#bb6bff',
    '#58efff',
    { speed: 0.5, width: 0.78, direction: 0, scale: 1, opacity: 1, blend: 'normal' },
  ]),
  preset(
    'Solar Cover',
    [
      'static',
      '#7b174f',
      '#7b174f',
      { speed: 1, width: 0.38, direction: 0, scale: 1, opacity: 1, blend: 'normal' },
    ],
    [
      'meteor',
      '#ffad24',
      '#170006',
      { speed: 0.5, width: 1, direction: 180, scale: 1, opacity: 0.99, blend: 'screen' },
    ],
    [
      'chase',
      '#ffefa7',
      '#180900',
      { speed: 0.5, width: 0.21, direction: 180, scale: 1, opacity: 0.96, blend: 'screen' },
    ],
  ),
  preset(
    'Tidal',
    [
      'scanner',
      '#4eeacb',
      '#4726ff',
      { speed: 0.625, width: 0.45, direction: 0, scale: 1, opacity: 1, blend: 'normal' },
    ],
    [
      'scanner',
      '#9876ff',
      '#1a00ff',
      { speed: 0.625, width: 0.45, direction: 180, scale: 1, opacity: 0.95, blend: 'screen' },
    ],
  ),
  preset(
    'Crossfire',
    [
      'dual',
      '#ff265f',
      '#ff9945',
      { speed: 0.5, width: 0.51, direction: 0, scale: 1, opacity: 1, blend: 'normal' },
    ],
    [
      'dual',
      '#a23aff',
      '#ff84cc',
      { speed: 0.5, width: 0.51, direction: 180, scale: 1, opacity: 0.96, blend: 'screen' },
    ],
  ),
  preset('Jade Solid', [
    'static',
    '#21e683',
    '#21e683',
    { speed: 1, width: 0.38, direction: 0, scale: 1, opacity: 1, blend: 'normal' },
  ]),
  preset('Mint Breath', [
    'breathing',
    '#53ffb8',
    '#004433',
    { speed: 0.5, width: 0.38, direction: 0, scale: 1, opacity: 1, blend: 'normal' },
  ]),
  preset('Prism Sweep', [
    'rainbow',
    '#ff0000',
    '#0000ff',
    { speed: 0.25, width: 0.4, direction: 45, scale: 1.2, opacity: 1, blend: 'normal' },
  ]),
  preset(
    'Ice Ribbon',
    [
      'wave',
      '#092ba9',
      '#39eaff',
      { speed: 0.5, width: 0.4, direction: 30, scale: 1.8, opacity: 1, blend: 'normal' },
    ],
    [
      'wave',
      '#e5fcff',
      '#040806',
      { speed: 0.5, width: 0.4, direction: 150, scale: 1.8, opacity: 0.64, blend: 'screen' },
    ],
  ),
  preset(
    'Peach Bloom',
    [
      'wave',
      '#ff7765',
      '#782acc',
      { speed: 0.25, width: 0.4, direction: 120, scale: 1.2, opacity: 1, blend: 'normal' },
    ],
    [
      'wave',
      '#ffbf6d',
      '#200023',
      { speed: 0.5, width: 0.4, direction: 40, scale: 1.5, opacity: 0.8, blend: 'screen' },
    ],
  ),
  preset(
    'Pink Meteor',
    [
      'meteor',
      '#ff42af',
      '#471694',
      { speed: 0.75, width: 0.63, direction: 0, scale: 1, opacity: 1, blend: 'normal' },
    ],
    [
      'chase',
      '#ffe7fb',
      '#130028',
      { speed: 0.75, width: 0.14, direction: 0, scale: 1, opacity: 0.86, blend: 'screen' },
    ],
  ),
  preset(
    'Laser Scan',
    [
      'scanner',
      '#4dff7c',
      '#147521',
      { speed: 1.25, width: 0.18, direction: 0, scale: 1, opacity: 1, blend: 'normal' },
    ],
    [
      'scanner',
      '#c0ffe3',
      '#063913',
      { speed: 1.25, width: 0.18, direction: 180, scale: 1, opacity: 0.99, blend: 'screen' },
    ],
  ),
  preset(
    'Glacier Spin',
    [
      'meteor',
      '#3cfff5',
      '#041b90',
      { speed: 1, width: 0.87, direction: 180, scale: 2, opacity: 1, blend: 'normal' },
    ],
    [
      'chase',
      '#daf9ff',
      '#102ea6',
      { speed: 1, width: 0.23, direction: 180, scale: 2, opacity: 0.9, blend: 'screen' },
    ],
  ),
  preset(
    'Magnetic',
    [
      'scanner',
      '#ff4b87',
      '#810b1f',
      { speed: 0.625, width: 0.19, direction: 0, scale: 1, opacity: 1, blend: 'normal' },
    ],
    [
      'scanner',
      '#559fff',
      '#001a42',
      { speed: 0.625, width: 0.19, direction: 180, scale: 1, opacity: 0.95, blend: 'screen' },
    ],
    [
      'breathing',
      '#582b6f',
      '#000000',
      { speed: 0.5, width: 0.38, direction: 0, scale: 1, opacity: 0.6, blend: 'screen' },
    ],
  ),
  preset(
    'Violet Veil',
    [
      'wave',
      '#1b0b62',
      '#8245ff',
      { speed: 0.25, width: 0.38, direction: 45, scale: 1.6, opacity: 1, blend: 'normal' },
    ],
    [
      'wave',
      '#be9cff',
      '#10012f',
      { speed: 0.25, width: 0.38, direction: 135, scale: 1.6, opacity: 0.88, blend: 'screen' },
    ],
  ),
  preset('Fan Sequential', ['sequential', '#00f5de', '#331479', { speed: 0.5, width: 0.32 }]),
  preset('Fan Cover', ['cover', '#ff8948', '#8026ff', { speed: 0.5, width: 0.32 }]),
  preset('Fan Tidal', ['tide', '#00ffda', '#29166d', { speed: 0.5, width: 0.32 }]),
  preset('Fan Rotate', ['rotate', '#ff77cb', '#4409ca', { speed: 0.5, width: 0.32 }]),
  preset('Fan Magnetic', ['magnet', '#ff3b72', '#469aff', { speed: 0.5, width: 0.32 }]),
  preset('Fan Open Close', ['iris', '#cb94ff', '#180840', { speed: 0.5, width: 0.32 }]),
  preset('Infinity Tunnel', ['tunnel', '#00ecff', '#6a13bc', { speed: 0.5, width: 0.32 }]),
  preset('Edge Runner', ['edge', '#ffbd49', '#872252', { speed: 0.5, width: 0.32 }]),
  preset('Rotor', ['rotor', '#7dff63', '#034436', { speed: 0.5, width: 0.32 }]),
  preset('Signal Line', ['edge', '#ff3151', '#290323', { path: 'global', width: 0.08, speed: 0.5 }]),
  preset('Comet Train', [
    'meteor',
    '#ffbf55',
    '#820060',
    { path: 'global', scale: 4, width: 0.48, speed: 0.75 },
  ]),
  preset('Pacific', ['wave', '#041948', '#0de8ab', { direction: 65, scale: 2, speed: 0.25 }]),
  preset('Velvet Sky', ['aurora', '#ff3568', '#28106d', { scale: 2, speed: 0.5 }]),
  preset('Polar Express', ['sequential', '#adf0ff', '#2030ab', { path: 'global', scale: 3 }]),
  preset('Meteor Rain', ['meteor', '#edfdff', '#7352ff', { target: 'cables', width: 0.55 }]),
  preset('Ember Comet', [
    'meteor',
    '#fff4ba',
    '#ff3812',
    { target: 'cables', width: 0.7, direction: 180, speed: 1.4 },
  ]),
  preset('Ion Express', ['chase', '#42ffec', '#15102e', { target: 'cables', scale: 2, width: 0.35 }]),
  preset('Stardust', ['shower', '#f5fdff', '#9171ff', { target: 'cables', width: 0.38, speed: 0.85 }]),
  preset('Electric Current', [
    'chase',
    '#9fffff',
    '#1229a3',
    { target: 'cables', width: 0.38, scale: 2, speed: 1.35 },
  ]),
  preset('Twin Surge', ['counter', '#ff4f98', '#53eaff', { target: 'cables', width: 0.4, speed: 0.65 }]),
  preset('Waterfall', ['tunnel', '#dcfbff', '#0062fa', { target: 'cables', width: 0.48, speed: 0.88 }]),
  preset('Relay Comet', ['meteor', '#dbfffa', '#2a0cbf', { path: 'relay', speed: 0.35, width: 0.24 }]),
  preset('Return Pulse', [
    'chase',
    '#ffad78',
    '#450044',
    { path: 'relay', direction: 180, width: 0.23, speed: 0.45 },
  ]),
  preset('Circuit Storm', ['shower', '#ffffff', '#26adff', { path: 'relay', width: 0.28, speed: 0.52 }]),
  preset('Prism Stream', ['rainbow', '#56fcea', '#ca49ff', { target: 'cables', speed: 0.65 }]),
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
export function parseRelay(input: RelayStep[]) {
  valid(Array.isArray(input) && input.length <= 280)
  const seen = new Set<string>()
  return input.map((step) => {
    valid(
      step &&
        typeof step.id === 'string' &&
        /^[a-zA-Z0-9_-]{1,80}$/.test(step.id) &&
        !seen.has(step.id) &&
        typeof step.reverse === 'boolean',
    )
    seen.add(step.id)
    return { id: step.id, reverse: step.reverse }
  })
}
export function parseConfig(input: unknown): StudioConfig {
  const s = input as StudioConfig
  valid(s && Array.isArray(s.layers) && s.layers.length >= 1 && s.layers.length <= 16)
  const ids = new Set<string>()
  const layers = s.layers.map((l) => {
    valid(l && effectIds.includes(l.effect) && !ids.has(l.id))
    ids.add(title(l.id))
    valid(l.flow === undefined || typeof l.flow === 'boolean')
    valid([l.colorA, l.colorB].every((v) => typeof v === 'string' && /^#[a-f\d]{6}$/i.test(v)))
    valid(
      typeof l.enabled === 'boolean' &&
        typeof l.solo === 'boolean' &&
        ['normal', 'add', 'screen'].includes(l.blend) &&
        ['fan', 'global', 'relay'].includes(l.path),
    )
    valid(
      typeof l.target === 'string' &&
        /^(all|cables|(fan|group|zone):[a-zA-Z0-9_-]{1,80}|part:[a-zA-Z0-9_-]{1,80}:[a-zA-Z0-9_-]{1,48}|led:[a-zA-Z0-9_-]{1,80}:\d{1,4})$/.test(
          l.target,
        ),
    )
    return {
      ...(l.relay === undefined ? {} : { relay: parseRelay(l.relay) }),
      ...(l.gradient === undefined ? {} : { gradient: parseGradient(l.gradient) }),
      ...(l.flow === undefined ? {} : { flow: l.flow }),
      ...(l.track === undefined ? {} : { track: parseTrack(l.track) }),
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
