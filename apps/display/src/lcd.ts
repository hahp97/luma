import { parseWidgets, type Widget } from './widgets'
import { parseClip, type Clip } from './videoModel'
import { capacities } from '../../../packages/device-sdk/src/compile'
export const sizes = [
  [480, 320],
  [320, 240],
  [240, 240],
  [480, 480],
  [800, 480],
  [960, 540],
  [1280, 400],
  [2400, 1080],
] as const
export const layouts = ['dashboard', 'clock', 'text', 'photo', 'dual', 'custom'] as const
export type LCDProfile = {
  widgets: Widget[]
  name: string
  size: number
  split: number
  swap: boolean
  portrait: boolean
  layout: (typeof layouts)[number]
  caption: string
  accent: string
  clip: Clip | null
  port: number
  led: number
  panX: number
  panY: number
  zoom: number
  sync: boolean
  brightness: number
  fit: 'cover' | 'contain'
  photo: string
}
export const defaults: LCDProfile = {
  widgets: [],
  name: 'Luma 01',
  size: 0,
  split: 50,
  swap: false,
  portrait: false,
  layout: 'dashboard',
  caption: 'LUMA',
  accent: '#61f4cf',
  clip: null,
  port: 0,
  led: 0,
  panX: 50,
  panY: 50,
  zoom: 100,
  sync: false,
  brightness: 100,
  fit: 'cover',
  photo: '',
}
export const profileLimit = 12
export const fileLimit = 1_500_000
export function dimensions(p: LCDProfile): [number, number] {
  const [w, h] = sizes[p.size]
  return p.portrait ? [h, w] : [w, h]
}
export function parseProfile(raw: unknown): LCDProfile {
  const p = raw as LCDProfile
  if (
    !p ||
    typeof p.name !== 'string' ||
    !p.name.trim() ||
    p.name.length > 36 ||
    !Number.isInteger(p.size) ||
    p.size < 0 ||
    p.size >= sizes.length ||
    (p.split !== undefined && (!Number.isInteger(p.split) || p.split < 35 || p.split > 65)) ||
    (p.swap !== undefined && typeof p.swap !== 'boolean') ||
    typeof p.portrait !== 'boolean' ||
    !layouts.includes(p.layout) ||
    typeof p.caption !== 'string' ||
    p.caption.length > 24 ||
    typeof p.accent !== 'string' ||
    !/^#[a-f0-9]{6}$/i.test(p.accent) ||
    typeof p.sync !== 'boolean' ||
    !Number.isInteger(p.brightness) ||
    p.brightness < 0 ||
    p.brightness > 100 ||
    !['cover', 'contain'].includes(p.fit) ||
    typeof p.photo !== 'string' ||
    p.photo.length > 1_400_000 ||
    (p.photo !== '' && !/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(p.photo))
  )
    throw Error('Invalid LCD profile')
  const integer = (value: unknown, fallback: number, min: number, max: number) => {
    if (value === undefined) return fallback
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max)
      throw Error('Invalid LCD control')
    return value
  }
  const port = integer(p.port, 0, 0, capacities.length - 1)
  const { name, size, portrait, layout, caption, accent, sync, brightness, fit, photo } = p
  return {
    widgets: parseWidgets(p.widgets),
    clip: p.clip == null ? null : parseClip(p.clip),
    port,
    led: integer(p.led, 0, 0, capacities[port] - 1),
    zoom: integer(p.zoom, 100, 100, 300),
    panX: integer(p.panX, 50, 0, 100),
    panY: integer(p.panY, 50, 0, 100),
    split: p.split ?? 50,
    swap: p.swap ?? false,
    name: name.trim(),
    size,
    portrait,
    layout,
    caption,
    accent,
    sync,
    brightness,
    fit,
    photo,
  }
}
export const encodeProfile = (p: LCDProfile) =>
  JSON.stringify({ format: 'luma.lcd', version: 1, profile: parseProfile(p) }, null, 2)
export function decodeProfile(text: string) {
  if (new TextEncoder().encode(text).length > fileLimit) throw Error('LCD file too large')
  const value = JSON.parse(text)
  if (value?.format !== 'luma.lcd' || value.version !== 1) throw Error('Invalid LCD file')
  return parseProfile(value.profile)
}
export function saveProfile(list: LCDProfile[], p: LCDProfile) {
  const next = parseProfile(p)
  const out = [next, ...list.filter((r) => r.name.toLowerCase() !== next.name.toLowerCase())]
  if (out.length > profileLimit) throw Error('LCD library full')
  return out
}
export function imageBounds(
  width: number,
  height: number,
  w: number,
  h: number,
  fit: 'cover' | 'contain',
  zoom = 100,
  panX = 50,
  panY = 50,
) {
  const k =
    ((fit === 'cover' ? Math.max(w / width, h / height) : Math.min(w / width, h / height)) * zoom) / 100
  return [
    ((w - width * k) * panX) / 100,
    ((h - height * k) * panY) / 100,
    width * k,
    height * k,
  ] as const
}
export function sensors(seconds: number) {
  const cpu = Math.round(53 + 8 * Math.sin(seconds / 6) + 3 * Math.cos(seconds / 2))
  const load = Math.round(39 + 18 * Math.cos(seconds / 5) + 6 * Math.sin(seconds / 3))
  return { cpu, load }
}
