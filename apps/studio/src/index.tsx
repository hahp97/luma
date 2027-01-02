/** @jsxImportSource ../../hub/src/locale */
import { useLanguage } from '../../hub/src/locale/language'
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Box,
  ChevronDown,
  Copy,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  Focus,
  FolderOpen,
  GripVertical,
  Layers3,
  Moon,
  Pause,
  Play,
  Plus,
  Power,
  Redo2,
  Save,
  SkipBack,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Undo2,
  Upload,
  X,
  Zap,
} from 'lucide-react'
import { parsePack, collectionFile } from '../../../packages/device-sdk/src/pack'
import { Face } from '../../hub/src/editor/Face'
import { channel, count, dots, label, model, type Scene } from '../../hub/src/editor/model'
import { send, hex } from '../../../packages/ui/src'
import type { Snapshot } from '../../../packages/device-sdk/src'
import {
  effectNames,
  makeLayer,
  parseConfig,
  presets,
  type Effect,
  type Layer,
  type StudioConfig,
} from '../../../packages/device-sdk/src/studio'
import { RelayPanel, RouteMap, stops } from './Relay'
import { relaySegments } from '../../../packages/device-sdk/src/relay'
import { studioLayout } from '../../hub/src/editor/layout'
import { Collection } from './Collection'
import { Designer, gradientLayer } from './Designer'
import { Timeline } from './Timeline'
import './studio.css'

type Props = {
  scene: Scene
  led: boolean
  device: Snapshot
  notify: (message: string) => void
}
type TargetOption = { value: string; label: string }
type SavedScene = { id: string; config: StudioConfig; author?: string }
const savedKey = 'luma.studio.scenes.1'
const eventNames = {
  normal: 'Sẵn sàng',
  boot: 'Đang bật PC',
  shutdown: 'Đang tắt PC',
  sleep: 'Đang ngủ',
  wake: 'Đang thức dậy',
  off: 'Đã tắt',
}
const events = [
  { action: 'boot', label: 'Bật PC', Icon: Power },
  { action: 'shutdown', label: 'Tắt PC', Icon: Square },
  { action: 'sleep', label: 'Ngủ', Icon: Moon },
  { action: 'wake', label: 'Đánh thức', Icon: Sun },
] as const
type Transport = 'play' | 'pause' | 'stop' | 'seek' | (typeof events)[number]['action']

function readSaved(): SavedScene[] {
  try {
    const records: unknown = JSON.parse(localStorage.getItem(savedKey) ?? '[]')
    if (!Array.isArray(records)) return []
    return records.slice(0, 24).flatMap((r) => {
      try {
        return typeof r?.id === 'string'
          ? [
              {
                id: r.id,
                config: parseConfig(r.config),
                author: typeof r.author === 'string' ? r.author.slice(0, 80) : undefined,
              },
            ]
          : []
      } catch {
        return []
      }
    })
  } catch {
    return []
  }
}
function formatTime(value: number) {
  const seconds = Math.floor(value)
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0')
}
function layerSwatch(layer: Layer): CSSProperties {
  return { '--swatch-a': layer.colorA, '--swatch-b': layer.colorB } as CSSProperties
}
function targetOptions(scene: Scene) {
  const fans: TargetOption[] = []
  const groups = new Map<string, number>()
  const parts = new Map<string, string>()
  const zones = new Map<string, string>()
  const leds: Record<string, TargetOption[]> = {}
  const owners = new Map<string, Set<string>>()
  const fanChannels = new Map<string, Set<string>>()
  const zoneChannels = new Map<string, Set<string>>()

  scene.fans.forEach((fan, i) => {
    if (fan.port < 0) return
    fans.push({
      value: 'fan:' + fan.id,
      label: (model(scene, fan).cable ? 'Dây ' : 'Quạt ') + (i + 1) + ' · ' + model(scene, fan).name,
    })
    if (fan.group) groups.set(fan.group, (groups.get(fan.group) ?? 0) + 1)
    const template = model(scene, fan)
    leds[fan.id] = Array.from({ length: count(template) }, (_, n) => ({
      value: 'led:' + fan.id + ':' + n,
      label: (model(scene, fan).cable ? 'Dây ' : 'Quạt ') + (i + 1) + ' · LED ' + (n + 1),
    }))
    for (const dot of dots(template)) {
      const address = fan.port + ':' + channel(scene, fan, dot.address)
      const channelOwners = owners.get(address) ?? new Set<string>()
      channelOwners.add(fan.id + ':' + dot.z.id)
      owners.set(address, channelOwners)
      const fanSet = fanChannels.get(fan.id) ?? new Set<string>()
      fanSet.add(address)
      fanChannels.set(fan.id, fanSet)
      const zoneSet = zoneChannels.get(dot.z.id) ?? new Set<string>()
      zoneSet.add(address)
      zoneChannels.set(dot.z.id, zoneSet)
      parts.set(
        'part:' + fan.id + ':' + dot.z.id,
        (template.cable ? 'Dây ' : 'Quạt ') + (i + 1) + ' · ' + label(dot.z),
      )
      zones.set(dot.z.id, label(dot.z))
    }
  })
  const names: Record<string, string> = { top: 'Cụm trên', side: 'Cụm bên', bottom: 'Cụm đáy' }
  const groupItems = [...groups].map(([id, n], i) => ({
    value: 'group:' + id,
    label: (names[id] ?? 'Nhóm ' + (i + 1)) + ' · ' + n + ' quạt',
  }))
  const zoneItems = [...zones].map(([id, name]) => ({ value: 'zone:' + id, label: name }))
  const ledItems = Object.values(leds).flat()
  const partItems = [...parts].map(([value, label]) => ({ value, label }))
  const all = new Set([
    'all',
    ...[...fans, ...groupItems, ...zoneItems, ...partItems, ...ledItems].map((x) => x.value),
  ])
  if (scene.fans.some((f) => f.port >= 0 && model(scene, f).cable)) all.add('cables')
  function shared(target: string) {
    const [type, id, index] = target.split(':')
    if (type === 'all') return false
    const hasShared = (addresses: Set<string> | undefined) =>
      !!addresses && Array.from(addresses).some((a) => (owners.get(a)?.size ?? 0) > 1)
    if (type === 'part') return hasShared(zoneChannels.get(index))
    if (type === 'fan') return hasShared(fanChannels.get(id))
    if (type === 'zone') return hasShared(zoneChannels.get(id))
    if (type === 'group')
      return scene.fans.some((f) => f.group === id && hasShared(fanChannels.get(f.id)))
    const fan = scene.fans.find((f) => f.id === id)
    return !!fan && (owners.get(fan.port + ':' + channel(scene, fan, Number(index)))?.size ?? 0) > 1
  }
  return { fans, groupItems, partItems, zoneItems, ledItems, all, shared }
}
function RangeField({
  title,
  value,
  min,
  max,
  step,
  display,
  change,
}: {
  title: string
  value: number
  min: number
  max: number
  step: number
  display: (n: number) => string
  change: (n: number) => void
}) {
  const [draft, edit] = useState<number | null>(null)
  const pending = useRef<number | null>(null)
  function commit() {
    if (pending.current !== null) change(pending.current)
    pending.current = null
    edit(null)
  }
  return (
    <label className="st-range">
      <span>
        {title} <output>{display(draft ?? value)}</output>
      </span>
      <input
        type="range"
        aria-label={title}
        min={min}
        max={max}
        step={step}
        style={{ '--fill': (100 * ((draft ?? value) - min)) / (max - min) + '%' } as CSSProperties}
        value={draft ?? value}
        onChange={(e) => {
          pending.current = Number(e.target.value)
          edit(pending.current)
        }}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
    </label>
  )
}

export default function Studio({ scene, led, device, notify }: Props) {
  const en = useLanguage() === 'en'
  const live = device.studio!
  const config = live.config
  const [layerId, select] = useState(config.layers.at(-1)?.id ?? '')
  const [zoom, setZoom] = useState(1)
  const [measure, setMeasure] = useState({ w: 750, h: 480 })
  const [pickLed, setPickLed] = useState(false)
  const [designer, design] = useState(false)
  const [tracks, setTracks] = useState(false)
  const [collection, showCollection] = useState(false)
  const [library, openLibrary] = useState(false)
  const [saved, setSaved] = useState(readSaved)
  const [pack, review] = useState<ReturnType<typeof parsePack> | null>(null)
  const [author, credit] = useState('')
  const [pending, askImport] = useState<StudioConfig | null>(null)
  const [dropLayer, setDropLayer] = useState<string | null>(null)
  const [history, setHistory] = useState<StudioConfig[]>([])
  const [redo, setRedo] = useState<StudioConfig[]>([])
  const stage = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const layer = config.layers.find((l) => l.id === layerId) ?? config.layers.at(-1)!
  const [editingRoute, editRoute] = useState('')
  const [focus, highlight] = useState('')
  const routing = layer.path === 'relay' && editingRoute === layer.id
  const route = useMemo(
    () => (routing ? stops(scene, relaySegments(studioLayout(scene), layer)) : []),
    [scene, routing, layer.target, layer.relay],
  )
  const showRoute = () => {
    setPickLed(false)
    editRoute(layer.id)
  }
  const targets = useMemo(() => targetOptions(scene), [scene])
  const missingTargets =
    pending?.layers.filter((l) => !targets.all.has(l.target)).map((l) => l.name) ?? []
  const drawing = useMemo(() => {
    const fans = scene.fans.map((fan, i) => {
      const angle = (fan.angle * Math.PI) / 180
      const half = ((Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle))) * fan.size) / 2
      return {
        fan,
        template: model(scene, fan),
        i,
        cx: fan.x + fan.size / 2,
        cy: fan.y + fan.size / 2,
        half,
      }
    })
    const lowX = Math.min(...fans.map((f) => f.cx - f.half))
    const highX = Math.max(...fans.map((f) => f.cx + f.half))
    const lowY = Math.min(...fans.map((f) => f.cy - f.half))
    const highY = Math.max(...fans.map((f) => f.cy + f.half))
    return { fans, lowX, lowY, w: highX - lowX, h: highY - lowY }
  }, [scene])
  useEffect(() => {
    const element = stage.current
    if (!element) return
    const ro = new ResizeObserver(([entry]) =>
      setMeasure({ w: entry.contentRect.width, h: entry.contentRect.height }),
    )
    ro.observe(element)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const syncSaved = (event: StorageEvent) => {
      if (event.key === savedKey || event.key === null) setSaved(readSaved())
    }
    window.addEventListener('storage', syncSaved)
    return () => window.removeEventListener('storage', syncSaved)
  }, [])

  const scale =
    Math.max(
      0.04,
      Math.min((measure.w - 68) / Math.max(1, drawing.w), (measure.h - 60) / Math.max(1, drawing.h)),
    ) * zoom
  const startX = (measure.w - drawing.w * scale) / 2
  const startY = (measure.h - drawing.h * scale) / 2

  async function apply(next: StudioConfig, playback = false) {
    try {
      await send({ op: 'studio', value: next })
      setHistory((current) => [...current.slice(-39), config])
      setRedo([])
      if (playback) {
        await send({ op: 'transport', action: 'seek', time: 0 })
        await send({ op: 'transport', action: 'play' })
      }
    } catch {
      notify('Không thể áp dụng cảnh hiệu ứng.')
    }
  }
  async function restore(previous: boolean) {
    const stack = previous ? history : redo
    if (!stack.length) return
    try {
      await send({ op: 'studio', value: stack.at(-1)! })
      const pop = previous ? setHistory : setRedo
      const push = previous ? setRedo : setHistory
      pop((current) => current.slice(0, -1))
      push((current) => [...current.slice(-39), config])
    } catch {
      notify('Không thể khôi phục thay đổi.')
    }
  }
  function transport(action: Transport, time?: number) {
    void send({ op: 'transport', action, time }).catch(() => notify('Không thể điều khiển cảnh.'))
  }
  function patch(values: Partial<Layer>) {
    void apply({
      ...config,
      layers: config.layers.map((item) => (item.id === layer.id ? { ...item, ...values } : item)),
    })
  }
  function move(from: number, to: number) {
    if (from < 0 || to < 0 || to >= config.layers.length || from === to) return
    const list = [...config.layers]
    list.splice(to, 0, list.splice(from, 1)[0])
    void apply({ ...config, layers: list })
  }
  function add(copy: boolean) {
    if (config.layers.length >= 16) return
    const base = makeLayer()
    const next = copy
      ? { ...layer, id: base.id, name: ('Bản sao · ' + layer.name).slice(0, 40), solo: false }
      : base
    const list = [...config.layers]
    list.splice(list.findIndex((l) => l.id === layer.id) + 1, 0, next)
    select(next.id)
    void apply({ ...config, layers: list })
  }
  function exportScene(bundle = false) {
    const json = bundle
      ? collectionFile(
          author,
          saved.map((s) => s.config),
        )
      : JSON.stringify({ format: 'luma.studio', version: 1, config }, null, 2)
    const url = URL.createObjectURL(
      new Blob([json], {
        type: 'application/json',
      }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = bundle
      ? 'Luma.luma-collection.json'
      : (config.name.replace(/[^\p{L}\d _-]+/gu, '-') || 'luma') + '.luma-scene.json'
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 10000)
  }
  async function importScene(e: ChangeEvent<HTMLInputElement>) {
    const chosen = e.currentTarget.files?.[0]
    e.currentTarget.value = ''
    if (!chosen) return
    try {
      if (chosen.size > 12_288_000) throw Error()
      const data = JSON.parse(await chosen.text())
      if (data?.format === 'luma.collection') {
        review(parsePack(data))
        return
      }
      if (chosen.size > 512000 || data?.format !== 'luma.studio' || data.version !== 1) throw Error()
      askImport(parseConfig(data.config))
    } catch {
      notify('Tệp cảnh Luma không hợp lệ.')
    }
  }
  function putSaved(list: SavedScene[]) {
    try {
      localStorage.setItem(savedKey, JSON.stringify(list))
      setSaved(list)
      return true
    } catch {
      notify('Không thể lưu thư viện cảnh.')
      return false
    }
  }
  function save() {
    const scenes = readSaved()
    const existing = scenes.find((x) => x.config.name === config.name)
    if (!existing && scenes.length >= 24) {
      notify('Thư viện đã đủ 24 cảnh. Xóa một cảnh hoặc xuất cảnh này ra JSON.')
      return
    }
    const next = { id: existing?.id ?? crypto.randomUUID(), config }
    const list = [next, ...scenes.filter((s) => s.id !== next.id)]
    if (putSaved(list)) notify('Đã lưu cảnh ' + config.name)
  }
  function loadPreset(next: StudioConfig) {
    if (next.layers.length !== 1 || next.layers[0].target !== 'cables') return load(next)
    if (!targets.all.has('cables')) {
      notify('Thêm dây nguồn vào sơ đồ và gán cổng ảo trước khi áp dụng.')
      return
    }
    const prior = config.layers.find(
      (l) =>
        l.target === 'cables' &&
        presets.some((p) => p.name === l.name && p.layers[0].target === 'cables'),
    )
    if (!prior && config.layers.length >= 16) {
      notify('Cảnh đã đủ 16 lớp. Hãy bỏ một lớp trước khi thêm hiệu ứng dây nguồn.')
      return
    }
    const cableLayer = {
      ...next.layers[0],
      name: next.name,
      id: prior?.id ?? crypto.randomUUID(),
      solo: prior?.solo ?? false,
    }
    select(cableLayer.id)
    void apply(
      { ...config, layers: [...config.layers.filter((l) => l.id !== prior?.id), cableLayer] },
      true,
    )
  }
  function load(next: StudioConfig, playback = true) {
    openLibrary(false)
    if (next.layers.some((l) => !targets.all.has(l.target))) {
      askImport(next)
      return
    }
    select(next.layers.at(-1)!.id)
    void apply(next, playback)
  }

  return (
    <>
      <section className="desk studio" aria-label="Studio hiệu ứng">
        <div className="st-toolbar">
          <div className="st-title">
            <span className="st-emblem">
              <Sparkles />
            </span>
            <div>
              <h2>Studio</h2>
              <span translate="no">{config.name}</span>
            </div>
          </div>
          <div className="st-toolbar-actions">
            <button title="LCD Studio" data-open-lcd onClick={() => window.luma.open('display')}>
              LCD
            </button>
            <button
              title="Effect Designer"
              aria-pressed={designer}
              className={designer ? 'lit' : ''}
              onClick={() => {
                design(!designer)
                setTracks(false)
              }}
            >
              Designer
            </button>
            <button className="fc-launch" title="Fan Collection" onClick={() => showCollection(true)}>
              Fan Collection
            </button>
            <button title="Hoàn tác cảnh" onClick={() => void restore(true)} disabled={!history.length}>
              <Undo2 />
            </button>
            <button title="Làm lại cảnh" onClick={() => void restore(false)} disabled={!redo.length}>
              <Redo2 />
            </button>
            <button
              title="Thư viện cảnh"
              className={library ? 'lit' : ''}
              onClick={() => openLibrary(!library)}
            >
              <FolderOpen />
              <span>Cảnh</span>
            </button>
            <button className="prime" title="Lưu cảnh" onClick={save}>
              <Save />
              <span>Lưu</span>
            </button>
          </div>
        </div>
        {designer ? (
          <Designer
            key={layer.id}
            layer={layer}
            time={live.time}
            duration={config.duration}
            playing={live.playing}
            full={config.layers.length >= 16}
            seek={(t) => transport('seek', t)}
            patch={(values) => {
              patch(values)
              if (!live.active) transport('seek', live.time)
            }}
            add={() => {
              const next = gradientLayer()
              next.target = layer.target
              next.path = layer.path
              next.relay = layer.relay
              next.solo = config.layers.some((l) => l.enabled && l.solo)
              select(next.id)
              void apply({ ...config, layers: [...config.layers, next] }, !live.active)
            }}
          />
        ) : tracks ? (
          <Timeline
            config={config}
            layer={layer}
            time={live.time}
            select={select}
            seek={(t) => transport('seek', t)}
            change={(track) => patch({ track })}
          />
        ) : (
          <div className="st-presets">
            <div className="st-preset-header">
              <span>
                <Zap /> Preset
              </span>
              <label className="st-preset-menu">
                <select
                  aria-label="Preset"
                  value={presets.findIndex((p) => p.name === config.name)}
                  onChange={(e) => {
                    const next = presets[Number(e.target.value)]
                    if (next) loadPreset(next)
                  }}
                >
                  <option value={-1}>Chọn preset</option>
                  {presets.map((p, i) => (
                    <option key={p.name} value={i}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </label>
            </div>
            <div className="st-preset-list">
              {presets.map((preset, i) => {
                const swatch = preset.layers.at(-1)!
                return (
                  <button
                    key={preset.name}
                    className={
                      'st-preset-card st-pattern-' +
                      (i % 4) +
                      (config.name === preset.name ? ' selected' : '')
                    }
                    style={layerSwatch(swatch)}
                    onClick={() => loadPreset(preset)}
                    aria-pressed={config.name === preset.name}
                  >
                    <span className="st-preset-art" />
                    <strong>{preset.name}</strong>
                    <small>{effectNames[swatch.effect]}</small>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="st-stage" ref={stage}>
          <div className="st-stage-status">
            <span className={'st-status-dot ' + (live.playing ? 'on' : '')} />
            {live.overlay
              ? 'Đang xem lớp tạm'
              : live.event === 'normal'
                ? live.playing
                  ? 'Đang phát'
                  : live.active
                    ? 'Tạm dừng'
                    : 'Xem trước'
                : eventNames[live.event]}
            {live.fps > 0 && <output>{Math.round(live.fps)} FPS</output>}
          </div>
          {drawing.fans.map(({ fan, template, i, cx, cy }) => {
            const targeted =
              (layer.target === 'cables' && template.cable) ||
              layer.target === 'fan:' + fan.id ||
              layer.target.startsWith('part:' + fan.id + ':') ||
              (!!fan.group && layer.target === 'group:' + fan.group) ||
              layer.target.startsWith('led:' + fan.id + ':')
            return (
              <div
                key={fan.id}
                className={
                  'st-fan' + (targeted ? ' targeted' : '') + (fan.port < 0 ? ' disconnected' : '')
                }
                style={{
                  left: startX + (cx - drawing.lowX - fan.size / 2) * scale,
                  top: startY + (cy - drawing.lowY - fan.size / 2) * scale,
                  width: fan.size * scale,
                  height: fan.size * scale,
                  transform: 'rotate(' + fan.angle + 'deg) scaleX(' + (fan.flip ? -1 : 1) + ')',
                }}
              >
                <button
                  className="st-fan-select"
                  type="button"
                  aria-label={(template.cable ? 'Chọn dây ' : 'Chọn quạt ') + (i + 1)}
                  disabled={fan.port < 0}
                  title={
                    fan.port < 0
                      ? 'Chưa gán cổng'
                      : template.name + (template.cable ? ' · Dây ' : ' · Quạt ') + (i + 1)
                  }
                  onClick={() => {
                    if (!routing) return patch({ target: 'fan:' + fan.id })
                    const id = fan.source || fan.id
                    const selected = route.find((r) => r.id === id)
                    if (!selected) return notify('Thiết bị nằm ngoài phạm vi của lớp.')
                    patch({
                      relay: [selected, ...route.filter((r) => r !== selected)].map(
                        ({ id, reverse }) => ({ id, reverse }),
                      ),
                    })
                  }}
                />
                <Face
                  template={template}
                  led={led || pickLed}
                  small
                  color={(d) => hex(device.frame[fan.port]?.[channel(scene, fan, d.address)] ?? 0)}
                  onDot={
                    pickLed && fan.port >= 0
                      ? (d) => patch({ target: 'led:' + fan.id + ':' + d.address })
                      : undefined
                  }
                />
              </div>
            )
          })}
          {!drawing.fans.length && <p className="st-empty">Thêm quạt trong Field để xem hiệu ứng.</p>}
          {layer.path === 'relay' && (
            <button className="relay-toggle" onClick={() => (routing ? editRoute('') : showRoute())}>
              {routing ? 'Ẩn đường chạy' : 'Xếp thứ tự Relay'}
            </button>
          )}
          {routing && (
            <RouteMap
              route={route}
              focus={focus}
              scale={scale}
              x={startX - drawing.lowX * scale}
              y={startY - drawing.lowY * scale}
            />
          )}
          <div className="st-stage-tools">
            <button
              disabled={routing}
              title="Chọn từng LED"
              aria-pressed={pickLed}
              className={pickLed ? 'lit' : ''}
              onClick={() => setPickLed(!pickLed)}
            >
              <Crosshair />
            </button>
            <button title="Vừa khung" onClick={() => setZoom(1)}>
              <Focus />
            </button>
            <button onClick={() => setZoom(zoom >= 1.4 ? 0.8 : zoom + 0.2)} title="Đổi độ phóng đại">
              {Math.round(100 * zoom)}%
            </button>
          </div>
        </div>

        <div className="st-transport">
          <div className="st-timeline">
            <button
              title="Timeline"
              className={tracks ? 'lit' : ''}
              onClick={() => {
                design(false)
                setTracks(!tracks)
              }}
            >
              Timeline
            </button>
            <button title="Về đầu" onClick={() => transport('seek', 0)}>
              <SkipBack />
            </button>
            <button
              className="prime"
              title={live.playing ? 'Tạm dừng' : 'Phát'}
              onClick={() => transport(live.playing ? 'pause' : 'play')}
            >
              {live.playing ? <Pause /> : <Play />}
            </button>
            <button title="Dừng" onClick={() => transport('stop')}>
              <Square />
            </button>
            <input
              type="range"
              aria-label="Tua cảnh"
              min={0}
              max={config.duration}
              step={0.01}
              style={{ '--fill': (100 * live.time) / config.duration + '%' } as CSSProperties}
              value={Math.min(live.time, config.duration)}
              onChange={(e) => transport('seek', Number(e.target.value))}
            />
            <output>
              {formatTime(live.time)} / {formatTime(config.duration)}
            </output>
          </div>
          <div className="st-power">
            <span>
              <Box /> PC ảo
            </span>
            <div>
              {events.map(({ action, label: name, Icon }) => (
                <button
                  key={action}
                  title={name}
                  className={live.event === action ? 'lit' : ''}
                  onClick={() => transport(action)}
                >
                  <Icon />
                  <span>{name}</span>
                </button>
              ))}
            </div>
            {(live.event === 'boot' || live.event === 'wake' || live.event === 'shutdown') && (
              <progress
                className="st-power-progress"
                value={live.progress}
                max={1}
                aria-label={eventNames[live.event]}
              />
            )}
            <output aria-live="polite">
              {live.event === 'normal' ? 'Sẵn sàng' : eventNames[live.event]}
            </output>
          </div>
        </div>

        {collection && (
          <Collection
            close={() => showCollection(false)}
            apply={(p) => {
              showCollection(false)
              loadPreset(p)
            }}
          />
        )}
        {library && (
          <div className="st-overlay">
            <div className="st-dialog" role="dialog" aria-modal="true" aria-label="Thư viện cảnh">
              <div className="st-dialog-head">
                <h3>Thư viện cảnh</h3>
                <button title="Đóng thư viện" onClick={() => openLibrary(false)}>
                  <X />
                </button>
              </div>
              <div className="st-library-tools">
                <button onClick={() => file.current?.click()}>
                  <Upload /> Nhập JSON
                </button>
                <button onClick={() => exportScene()}>
                  <Download /> Xuất JSON
                </button>
              </div>
              <input
                ref={file}
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                  openLibrary(false)
                  void importScene(e)
                }}
                hidden
              />
              <div className="st-library-tools">
                <input
                  placeholder="Tác giả bộ sưu tập"
                  aria-label="Tác giả bộ sưu tập"
                  maxLength={80}
                  value={author}
                  onChange={(e) => credit(e.target.value)}
                  style={{ minWidth: 0, width: 150 }}
                />
                <button disabled={!saved.length} onClick={() => exportScene(true)}>
                  Xuất bộ ({saved.length})
                </button>
              </div>
              {saved.length === 0 && <p>Chọn Lưu để thêm cảnh đang chỉnh vào thư viện.</p>}
              <ul>
                {saved.map((item) => (
                  <li key={item.id}>
                    <button
                      translate="no"
                      title={'Mở ' + item.config.name}
                      onClick={() => load(item.config)}
                    >
                      <FolderOpen />
                      {item.config.name}
                      {item.author ? ' · ' + item.author : ''}
                    </button>
                    <button
                      title={'Xóa ' + item.config.name}
                      onClick={() => putSaved(readSaved().filter((x) => x.id !== item.id))}
                    >
                      <Trash2 />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {pack && (
          <div className="st-overlay">
            <div className="st-dialog" role="dialog" aria-label="Nhập bộ sưu tập">
              <div className="st-dialog-head">
                <h3>Nhập bộ sưu tập</h3>
                <button title="Hủy" onClick={() => review(null)}>
                  <X />
                </button>
              </div>
              <p>
                {pack.author || 'Chưa ghi tác giả'} · {pack.scenes.length} cảnh
              </p>
              <p>{pack.scenes.map((s) => s.name).join(' · ')}</p>
              <p>Bỏ qua tên trùng. Giữ nguyên cảnh đang phát.</p>
              <button
                className="prime"
                onClick={() => {
                  const existing = readSaved()
                  const fresh = pack.scenes.filter(
                    (s) => !existing.some((r) => r.config.name === s.name),
                  )
                  if (existing.length + fresh.length > 24) {
                    review(null)
                    notify('Không đủ chỗ trong thư viện 24 cảnh.')
                    return
                  }
                  if (
                    putSaved([
                      ...existing,
                      ...fresh.map((config) => ({
                        id: crypto.randomUUID(),
                        config,
                        author: pack.author,
                      })),
                    ])
                  ) {
                    review(null)
                    openLibrary(true)
                  }
                }}
              >
                Nhập vào thư viện
              </button>
            </div>
          </div>
        )}
        {pending && (
          <div className="st-overlay">
            <div className="st-dialog" role="dialog" aria-modal="true" aria-label="Mở cảnh">
              <div className="st-dialog-head">
                <h3>Mở cảnh</h3>
                <button title="Hủy" onClick={() => askImport(null)}>
                  <X />
                </button>
              </div>
              <p>
                <strong translate="no">{pending.name}</strong> · {pending.layers.length} lớp
              </p>
              {missingTargets.length > 0 && (
                <p className="st-warning">
                  Vùng đích không có trong sơ đồ hiện tại. Chọn lại vùng cho {missingTargets.join(', ')}{' '}
                  sau khi mở.
                </p>
              )}
              <button
                className="prime"
                onClick={() => {
                  select(pending.layers.at(-1)!.id)
                  void apply(pending, true)
                  askImport(null)
                }}
              >
                Mở cảnh
              </button>
            </div>
          </div>
        )}
      </section>

      <div
        className={'inspector st-inspector' + (routing ? ' routing' : '')}
        key={routing ? 'relay' : 'properties'}
      >
        {routing && (
          <RelayPanel
            route={route}
            focus={focus}
            highlight={highlight}
            done={() => editRoute('')}
            custom={!!layer.relay?.length}
            backwards={Math.cos((layer.direction * Math.PI) / 180) < -1e-9}
            missing={layer.relay?.filter((s) => !route.some((r) => r.id === s.id)).length ?? 0}
            change={(steps) => patch({ relay: steps?.map(({ id, reverse }) => ({ id, reverse })) })}
          />
        )}

        <section className="effect-light" translate="no">
          <label>
            <span>
              <Sun />
              {en ? 'LED brightness' : 'Độ sáng LED'}
              <output>{device.brightness}%</output>
            </span>
            <input
              data-master-light
              type="range"
              min={0}
              max={100}
              step={1}
              aria-label={en ? 'LED brightness' : 'Độ sáng LED'}
              value={device.brightness}
              onChange={(e) =>
                void send({ op: 'brightness', value: e.currentTarget.valueAsNumber, fromEffects: true })
              }
            />
          </label>
          {!device.outputs?.led.active &&
            device.ledStart != null &&
            device.ledStart !== device.brightness && (
              <small>
                {en
                  ? 'USB starts at 5% unless you adjust this slider.'
                  : 'USB bắt đầu ở 5% nếu bạn chưa chỉnh thanh này.'}
              </small>
            )}
          {device.outputs?.led.ready && (
            <small>{en ? 'Live · all six ports' : 'Đang phát · cả 6 cổng'}</small>
          )}
        </section>
        <section className="st-layers">
          <div className="st-layer-head">
            <h3>
              <Layers3 /> Lớp hiệu ứng
            </h3>
            <span>{config.layers.length}/16</span>
            <button title="Thêm lớp" disabled={config.layers.length >= 16} onClick={() => add(false)}>
              <Plus />
            </button>
          </div>
          <div className="st-layer-list">
            {[...config.layers].reverse().map((item, reverseIndex) => {
              const i = config.layers.length - 1 - reverseIndex
              return (
                <div
                  className={
                    'st-layer' +
                    (layer.id === item.id ? ' active' : '') +
                    (dropLayer === item.id ? ' drop' : '')
                  }
                  key={item.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-luma-layer', item.id)
                    e.dataTransfer.effectAllowed = 'move'
                  }}
                  onDragEnd={() => setDropLayer(null)}
                  onDragOver={(e) => {
                    if (e.dataTransfer.types.includes('application/x-luma-layer')) {
                      e.preventDefault()
                      setDropLayer(item.id)
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    setDropLayer(null)
                    move(
                      config.layers.findIndex(
                        (l) => l.id === e.dataTransfer.getData('application/x-luma-layer'),
                      ),
                      i,
                    )
                  }}
                >
                  <GripVertical className="st-grip" />
                  <span className="st-color-mark" style={layerSwatch(item)} />
                  <button
                    className="st-layer-select"
                    onClick={() => select(item.id)}
                    title={'Sửa ' + item.name}
                    aria-pressed={layer.id === item.id}
                  >
                    <b translate="no">{item.name}</b>
                    <small>
                      {item.name === effectNames[item.effect]
                        ? Math.round(item.opacity * 100) +
                          '% · ' +
                          (item.target === 'all'
                            ? 'Toàn Field'
                            : item.target.startsWith('led:')
                              ? 'Một LED'
                              : 'Vùng chọn')
                        : effectNames[item.effect]}
                    </small>
                  </button>
                  <button
                    className={item.solo ? 'lit' : ''}
                    title={'Phát riêng ' + item.name}
                    aria-pressed={item.solo}
                    onClick={() =>
                      void apply({
                        ...config,
                        layers: config.layers.map((x) =>
                          x.id === item.id
                            ? { ...x, solo: !x.solo, enabled: x.solo ? x.enabled : true }
                            : x,
                        ),
                      })
                    }
                  >
                    S
                  </button>
                  <button
                    title={(item.enabled ? 'Ẩn ' : 'Hiện ') + item.name}
                    onClick={() =>
                      void apply({
                        ...config,
                        layers: config.layers.map((x) =>
                          x.id === item.id
                            ? { ...x, enabled: !x.enabled, solo: x.enabled ? false : x.solo }
                            : x,
                        ),
                      })
                    }
                  >
                    {item.enabled ? <Eye /> : <EyeOff />}
                  </button>
                </div>
              )
            })}
          </div>
          <div className="st-layer-actions">
            <button
              title="Đưa lớp lên"
              disabled={layer.id === config.layers.at(-1)?.id}
              onClick={() => {
                const i = config.layers.indexOf(layer)
                move(i, i + 1)
              }}
            >
              <ArrowUp />
            </button>
            <button
              title="Đưa lớp xuống"
              disabled={layer.id === config.layers[0]?.id}
              onClick={() => {
                const i = config.layers.indexOf(layer)
                move(i, i - 1)
              }}
            >
              <ArrowDown />
            </button>
            <button title="Nhân bản lớp" disabled={config.layers.length >= 16} onClick={() => add(true)}>
              <Copy />
            </button>
            <button
              title="Xóa lớp"
              disabled={config.layers.length <= 1}
              onClick={() =>
                void apply({ ...config, layers: config.layers.filter((l) => l.id !== layer.id) })
              }
            >
              <Trash2 />
            </button>
          </div>
        </section>
        <section className="st-properties" aria-label="Thuộc tính lớp">
          <h3>Thuộc tính</h3>
          <div className="st-fields" key={layer.id}>
            <label>
              Tên lớp
              <input
                key={layer.name}
                defaultValue={layer.name}
                aria-label="Tên lớp"
                maxLength={40}
                onBlur={(e) => {
                  const value = e.target.value.trim()
                  if (value && value !== layer.name) patch({ name: value })
                  else e.target.value = layer.name
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                }}
              />
            </label>
            <label>
              Hiệu ứng
              <select
                aria-label="Hiệu ứng lớp"
                value={layer.effect}
                onChange={(e) => {
                  const effect = e.target.value as Effect
                  patch({
                    effect,
                    name: layer.name === effectNames[layer.effect] ? effectNames[effect] : layer.name,
                  })
                }}
              >
                {Object.entries(effectNames).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="st-span">
              Phạm vi
              <select
                aria-label="Phạm vi lớp"
                value={layer.target}
                onChange={(e) => patch({ target: e.target.value })}
              >
                {!targets.all.has(layer.target) && (
                  <option value={layer.target}>Vùng đích không tồn tại</option>
                )}
                <option value="all">Toàn bộ Field</option>
                {targets.all.has('cables') && <option value="cables">Tất cả dây nguồn</option>}
                {(
                  [
                    ['Nhóm', targets.groupItems],
                    ['Quạt', targets.fans],
                    ['Vùng từng quạt', targets.partItems],
                    ['Vùng', targets.zoneItems],
                    ['LED', targets.ledItems],
                  ] as const
                ).map(
                  ([group, items]) =>
                    items.length > 0 && (
                      <optgroup key={group} label={group}>
                        {items.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </optgroup>
                    ),
                )}
              </select>
            </label>
            {targets.shared(layer.target) && (
              <p className="st-span st-warning">Phạm vi dùng chung địa chỉ với vùng hoặc quạt khác.</p>
            )}
            <label>
              Hòa trộn
              <select
                value={layer.blend}
                onChange={(e) => patch({ blend: e.target.value as Layer['blend'] })}
              >
                <option value="normal">Normal</option>
                <option value="add">Add</option>
                <option value="screen">Screen</option>
              </select>
            </label>
            <label>
              Đường chạy
              <select
                aria-label="Đường chạy"
                value={layer.path}
                onChange={(e) => patch({ path: e.target.value as Layer['path'] })}
              >
                <option value="fan">Từng thiết bị</option>
                <option value="global">Toàn dải LED</option>
                <option value="relay">
                  {layer.relay?.length ? 'Relay tùy chỉnh' : 'Quạt → Dây nguồn'}
                </option>
              </select>
            </label>
            <label className="st-color">
              Màu đầu{' '}
              <input
                type="color"
                aria-label="Màu đầu"
                value={layer.colorA}
                onChange={(e) => patch({ colorA: e.target.value })}
              />
              <output>{layer.colorA}</output>
            </label>
            <label className="st-color">
              Màu cuối{' '}
              <input
                type="color"
                aria-label="Màu cuối"
                value={layer.colorB}
                onChange={(e) => patch({ colorB: e.target.value })}
              />
              <output>{layer.colorB}</output>
            </label>
            <RangeField
              title="Độ mờ"
              value={layer.opacity}
              min={0}
              max={1}
              step={0.01}
              display={(n) => Math.round(n * 100) + '%'}
              change={(n) => patch({ opacity: n })}
            />
            <RangeField
              title="Tốc độ"
              value={layer.speed}
              min={0.1}
              max={5}
              step={0.1}
              display={(n) => n.toFixed(1) + '×'}
              change={(n) => patch({ speed: n })}
            />
            <RangeField
              title="Hướng"
              value={layer.direction}
              min={-360}
              max={360}
              step={5}
              display={(n) => n + '°'}
              change={(n) => patch({ direction: n })}
            />
            <RangeField
              title="Bề rộng"
              value={layer.width}
              min={0.02}
              max={1}
              step={0.01}
              display={(n) => Math.round(n * 100) + '%'}
              change={(n) => patch({ width: n })}
            />
            <RangeField
              title="Tần số"
              value={layer.scale}
              min={0.25}
              max={10}
              step={0.25}
              display={(n) => n + '×'}
              change={(n) => patch({ scale: n })}
            />
          </div>
          <div className="st-scene-fields">
            <label>
              Tên cảnh
              <input
                aria-label="Tên cảnh"
                maxLength={48}
                key={config.name}
                defaultValue={config.name}
                onBlur={(e) => {
                  const next = e.target.value.trim()
                  if (next && next !== config.name) void apply({ ...config, name: next })
                  else e.target.value = config.name
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                }}
              />
            </label>
            <label>
              Vòng lặp (giây)
              <input
                aria-label="Thời lượng cảnh"
                type="number"
                key={config.duration}
                defaultValue={config.duration}
                min={2}
                max={120}
                onBlur={(e) => {
                  const value = e.currentTarget.valueAsNumber
                  if (Number.isFinite(value))
                    void apply({ ...config, duration: Math.max(2, Math.min(120, value)) })
                  else e.currentTarget.value = String(config.duration)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                }}
              />
            </label>
          </div>
        </section>
      </div>
    </>
  )
}
