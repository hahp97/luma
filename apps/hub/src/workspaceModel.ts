import { initial, free, count, model, type Scene, type Fan } from './editor/model'
import { readTemplate } from './editor/templateFile'
import { studioLayout } from './editor/layout'
import { parseLayout } from '../../../packages/device-sdk/src/compile'
import { parseConfig, type StudioConfig } from '../../../packages/device-sdk/src/studio'
import { parseRoute, type RouteFile } from '../../../packages/device-sdk/src/routeFile'
import { parseProfile, defaults, type LCDProfile, profileLimit } from '../../display/src/lcd'
import { decodeLinks, linkKey } from '../../display/src/sceneLinkModel'
import type { Snapshot } from '../../../packages/device-sdk/src'

export const workspaceLimit = 12 * 1024 * 1024
const fields = {
  scene: 'luma.workspace.1',
  language: 'luma.language.1',
  draft: 'luma.lcd.draft.1',
  profiles: 'luma.lcd.profiles.1',
  links: linkKey,
  saved: 'luma.studio.scenes.1',
  routes: 'luma.studio.routes.1',
  favorites: 'luma.favorites.1',
}
type Field = keyof typeof fields
export type Workspace = {
  format: 'luma.workspace'
  version: 1
  name: string
  scene: Scene
  config: StudioConfig
  brightness: number
  language: 'vi' | 'en'
  draft: LCDProfile
  profiles: LCDProfile[]
  links: [string, string][]
  saved: { id: string; config: StudioConfig; author?: string }[]
  routes: RouteFile[]
  favorites: string[]
}
function check(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid workspace')
}
const color = (v: string) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
const id = (v: string) => typeof v === 'string' && /^[\w-]{1,80}$/.test(v)
function list<T>(v: T[], max: number) {
  check(Array.isArray(v) && v.length <= max)
  return v
}
function unique(v: string[]) {
  check(new Set(v).size === v.length)
}
function layout(s: Scene): Scene {
  check(
    ['wave', 'radial', 'solid', 'rgb'].includes(s.effect) &&
      Number.isFinite(s.speed) &&
      Number.isFinite(s.dir),
  )
  check(list(s.stops, 4).length === 4 && s.stops.every(color))
  const templates = list(s.templates, 256).map((t) => {
    check(id(t.id))
    const clean = readTemplate(JSON.stringify({ ...t, format: 'luma.fan', version: 1 }))
    return { ...clean, id: t.id }
  })
  check(templates.length)
  unique(templates.map((t) => t.id))
  let budget = 0
  const fans = list(s.fans, 512).map((f): Fan => {
    const { x, y, id: key, model: ref, group, angle, flip, size, port, start, source, mirrored, ink } = f
    const t = templates.find((t) => t.id === ref)
    check(t && id(key) && (group === '' || id(group)) && typeof flip === 'boolean')
    check([x, y, angle, size].every((n) => Number.isFinite(n) && Math.abs(n) < 100000) && size > 0)
    check(
      (source === undefined || id(source)) && (mirrored === undefined || typeof mirrored === 'boolean'),
    )
    check(
      Number.isInteger(port) &&
        port >= -1 &&
        port <= 4 &&
        Number.isInteger(start) &&
        start >= 0 &&
        start < 120,
    )
    check(ink && typeof ink === 'object' && !Array.isArray(ink))
    for (const [k, v] of Object.entries(ink)) check(/^[\w-]{1,48}:\d{1,4}$/.test(k) && color(v))
    budget += t.zones.reduce(
      (n, z) => n + (z.on ? Math.max(z.n, t.zones.find((v) => v.id === z.link)?.n ?? 0) : 0),
      0,
    )
    check(budget <= 30000)
    return { x, y, id: key, model: ref, group, angle, flip, size, port, start, source, mirrored, ink }
  })
  unique(fans.map((f) => f.id))
  const scene = { templates, fans, stops: s.stops, dir: s.dir, speed: s.speed, effect: s.effect }
  for (const f of fans) {
    if (f.source) {
      const root = fans.find((r) => r.id === f.source)
      check(
        root &&
          !root.source &&
          f.port >= 0 &&
          root.port === f.port &&
          root.start === f.start &&
          count(model(scene, root)) === count(model(scene, f)),
      )
    } else check(f.port === -1 || free(scene, f, f.port, f.start))
  }
  parseLayout(studioLayout(scene))
  return scene
}
export function validateWorkspace(raw: unknown): Workspace {
  const p = raw as Workspace
  check(p?.format === 'luma.workspace' && p.version === 1)
  check(typeof p.name === 'string' && p.name.trim() && p.name.length <= 60)
  check(
    ['vi', 'en'].includes(p.language) &&
      Number.isInteger(p.brightness) &&
      p.brightness >= 0 &&
      p.brightness <= 100,
  )
  const scene = layout(p.scene)
  const profiles = list(p.profiles, profileLimit).map(parseProfile)
  unique(profiles.map((p) => p.name.toLowerCase()))
  const links = [...decodeLinks(JSON.stringify(p.links))]
  const saved = list(p.saved, 24).map((r) => {
    check(typeof r.id === 'string' && r.id.length <= 128 && r.id.length)
    check(r.author === undefined || (typeof r.author === 'string' && r.author.length <= 80))
    return { id: r.id, config: parseConfig(r.config), author: r.author }
  })
  unique(saved.map((r) => r.id))
  const routes = list(p.routes, 24).map(parseRoute)
  const favorites = list(p.favorites, 256)
  check(favorites.every((v) => typeof v === 'string' && v.length <= 128))
  return {
    format: p.format,
    version: 1,
    name: p.name.trim(),
    language: p.language,
    brightness: p.brightness,
    config: parseConfig(p.config),
    scene,
    draft: parseProfile(p.draft),
    profiles,
    links,
    saved,
    routes,
    favorites,
  }
}
export function captureWorkspace(s: Snapshot, name: string, store: Storage = localStorage): Workspace {
  const read = (f: Field, fallback: unknown = []) =>
    JSON.parse(store.getItem(fields[f]) ?? JSON.stringify(fallback))
  return validateWorkspace({
    format: 'luma.workspace',
    version: 1,
    name,
    brightness: s.brightness,
    config: s.studio?.config,
    scene: read('scene', initial()),
    language: store.getItem(fields.language) ?? 'vi',
    draft: read('draft', { ...defaults, caption: s.caption }),
    profiles: read('profiles'),
    links: read('links'),
    saved: read('saved'),
    routes: read('routes'),
    favorites: read('favorites'),
  })
}
// Shrink entries first. If a quota check fails, reverse exactly the writes that succeeded.
export function writeWorkspace(p: Workspace, store: Storage = localStorage) {
  const changes = (Object.keys(fields) as Field[])
    .map((f) => {
      const key = fields[f],
        oldValue = store.getItem(key),
        newValue = f === 'language' ? p.language : JSON.stringify(p[f])
      return { key, oldValue, newValue, delta: newValue.length - (oldValue?.length ?? 0) }
    })
    .filter((c) => c.oldValue !== c.newValue)
    .sort((a, b) => a.delta - b.delta)
  let done = 0
  try {
    for (const c of changes) {
      store.setItem(c.key, c.newValue)
      done++
    }
  } catch (e) {
    for (const c of changes.slice(0, done).reverse())
      if (c.oldValue === null) store.removeItem(c.key)
      else store.setItem(c.key, c.oldValue)
    throw e
  }
  return changes
}

export type Trigger = { kind: 'time' | 'event' | 'app'; value: string }
export const events = ['boot', 'sleep', 'wake', 'shutdown'] as const
export function trigger(kind: string, raw: string): Trigger {
  const value = raw.trim().toLowerCase()
  if (kind === 'time' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return { kind, value }
  if (kind === 'event' && events.some((e) => e === value)) return { kind, value }
  if (
    kind === 'app' &&
    /^[\p{L}\p{N} _().+-]{1,100}$/u.test(value) &&
    value.replace(/\.exe$/, '').trim()
  )
    return { kind, value: value.replace(/\.exe$/, '') }
  throw Error('Invalid trigger')
}
export function matches(rule: Trigger, time: Date, event: string, app: string) {
  if (rule.kind === 'time')
    return (
      time.getHours() * 60 + time.getMinutes() ===
      Number(rule.value.slice(0, 2)) * 60 + Number(rule.value.slice(3))
    )
  return rule.kind === 'event'
    ? rule.value === event
    : rule.value === app.toLowerCase().replace(/\.exe$/, '')
}
