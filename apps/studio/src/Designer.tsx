/** @jsxImportSource ../../hub/src/locale */
import { useRef, useState } from 'react'
import { Plus, Trash2, ArrowLeftRight, Diamond, Layers3 } from 'lucide-react'
import {
  paint,
  sampleColor,
  stopsOf,
  type Palette,
  type ColorStop,
} from '../../../packages/device-sdk/src/gradient'
import { emptyTrack, type Key } from '../../../packages/device-sdk/src/timeline'
import { makeLayer, type Layer } from '../../../packages/device-sdk/src/studio'
import './designer.css'

const palettes = [
  ['Lagoon', '#18219c', '#6851ff', '#00efd1', '#efffff'],
  ['Ember', '#37094d', '#ff287a', '#ff9b32', '#fff1ae'],
  ['Orchid', '#3c105d', '#9a47ff', '#ff65ce', '#ffd9ff'],
  ['Glacier', '#121b33', '#0975ff', '#00cde8', '#f1f9ff'],
  ['Acid', '#14382b', '#1dce89', '#c0fd3b', '#fff6ba'],
]
function fromStops(stops: ColorStop[]) {
  return { colorA: stops[0].color, colorB: stops.at(-1)!.color, gradient: stops.slice(1, -1) }
}
function preset(colors: string[]) {
  return fromStops(colors.slice(1).map((color, i) => ({ color, at: i / (colors.length - 2) })))
}
export function gradientLayer(): Layer {
  return {
    ...makeLayer('static'),
    ...preset(palettes[0]),
    name: 'Gradient',
    flow: true,
    blend: 'screen',
    opacity: 0.7,
    speed: 0.25,
  }
}
type Props = {
  layer: Layer
  time: number
  duration: number
  playing: boolean
  full: boolean
  seek: (t: number) => void
  patch: (changes: Partial<Layer>) => void
  add: () => void
}
export function Designer({ layer, time, duration, playing, full, seek, patch, add }: Props) {
  const [selected, choose] = useState(0)
  const [draft, preview] = useState<ColorStop[] | null>(null)
  const rail = useRef<HTMLDivElement>(null)
  const tr = layer.track ?? emptyTrack()
  const at = Math.max(0, Math.min(1, Math.round(((time - tr.delay) / duration) * 10000) / 10000))
  const frame =
    playing || time < tr.delay ? undefined : tr.keys.find((k) => Math.abs(k.at - at) < 0.00005)
  const base: Palette = {
    colorA: frame?.colorA ?? layer.colorA,
    colorB: frame?.colorB ?? layer.colorB,
    gradient: frame?.gradient ?? layer.gradient,
  }
  const stops = draft ?? stopsOf(base)
  const index = Math.min(selected, stops.length - 1)
  const moving = index > 0 && index < stops.length - 1
  const color = stops[index].color
  function store(keys: Key[]) {
    patch({ track: { ...tr, keys: keys.sort((a, b) => a.at - b.at) } })
  }
  function update(p: Palette) {
    if (frame) store(tr.keys.map((k) => (k === frame ? { ...frame, ...p } : k)))
    else patch(p)
  }
  function insert(pos?: number) {
    if (stops.length >= 12) return
    if (pos === undefined) {
      let gap = 0
      for (let i = 1; i < stops.length; i++) {
        const size = stops[i].at - stops[i - 1].at
        if (size > gap) {
          gap = size
          pos = stops[i - 1].at + size / 2
        }
      }
    }
    const u = Math.round(pos! * 1000) / 1000
    if (stops.some((s) => Math.abs(s.at - u) < 0.001)) return
    const next = [
      ...stops,
      { at: u, color: '#' + sampleColor(fromStops(stops), u).toString(16).padStart(6, '0') },
    ].sort((a, b) => a.at - b.at)
    choose(next.findIndex((s) => s.at === u))
    update(fromStops(next))
  }
  function shift(i: number, u: number) {
    const left = stops[i - 1].at + 0.001,
      right = stops[i + 1].at - 0.001
    if (left > right) return stops
    return stops.map((s, j) =>
      i === j ? { ...s, at: Math.min(right, Math.max(left, Math.round(u * 1000) / 1000)) } : s,
    )
  }
  function position(x: number) {
    const rect = rail.current!.getBoundingClientRect()
    return (x - rect.left) / rect.width
  }
  function addKey() {
    seek(time)
    if (tr.keys.some((k) => Math.abs(k.at - at) < 0.00005)) return
    store([
      ...tr.keys,
      { ...base, gradient: base.gradient, opacity: layer.opacity, speed: layer.speed, at },
    ])
  }
  return (
    <div className="fx-editor">
      <div className="fx-bar">
        <strong>{frame ? 'Mốc ' + time.toFixed(2) + ' s' : 'Bảng màu lớp'}</strong>
        {palettes.map((row) => (
          <button
            className="fx-swatch"
            title={row[0]}
            key={row[0]}
            style={{ background: paint(preset(row)) }}
            onClick={() => {
              choose(0)
              update(preset(row))
            }}
          />
        ))}
        <button className="fx-add" title="Thêm lớp gradient" disabled={full} onClick={add}>
          <Layers3 /> Lớp gradient
        </button>
      </div>
      <div
        className="fx-rail"
        ref={rail}
        style={{ background: paint(fromStops(stops)) }}
        title="Nhấp để thêm điểm màu"
        onClick={(e) => {
          if (e.target === e.currentTarget) insert(position(e.clientX))
        }}
      >
        {stops.map((s, i) => (
          <button
            key={i}
            className="fx-stop"
            aria-pressed={i === index}
            title={'Điểm màu ' + (i + 1)}
            style={{ left: s.at * 100 + '%', background: s.color }}
            onPointerDown={(e) => {
              choose(i)
              if (i > 0 && i < stops.length - 1) e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId) && i > 0 && i < stops.length - 1)
                preview(shift(i, position(e.clientX)))
            }}
            onPointerUp={() => {
              if (draft) {
                update(fromStops(draft))
                preview(null)
              }
            }}
            onPointerCancel={() => preview(null)}
            onClick={() => choose(i)}
            onKeyDown={(e) => {
              if (i > 0 && i < stops.length - 1 && ['ArrowRight', 'ArrowLeft'].includes(e.key)) {
                e.preventDefault()
                update(fromStops(shift(i, s.at + (e.key === 'ArrowRight' ? 0.01 : -0.01))))
              }
            }}
          />
        ))}
      </div>
      <div className="fx-bar">
        <input
          aria-label="Màu điểm"
          type="color"
          value={color}
          onChange={(e) =>
            update(fromStops(stops.map((s, i) => (i === index ? { ...s, color: e.target.value } : s))))
          }
        />
        <code>{color.toUpperCase()}</code>
        <span>{Math.round(stops[index].at * 1000) / 10}%</span>
        <button title="Thêm điểm màu" disabled={stops.length >= 12} onClick={() => insert()}>
          <Plus />
        </button>
        <button
          title="Xóa điểm màu"
          disabled={!moving}
          onClick={() => {
            update(fromStops(stops.filter((_, i) => i !== index)))
            choose(index - 1)
          }}
        >
          <Trash2 />
        </button>
        <button
          title="Đảo bảng màu"
          onClick={() => {
            update(
              fromStops(
                stops
                  .slice()
                  .reverse()
                  .map((s) => ({ ...s, at: 1 - s.at })),
              ),
            )
            choose(stops.length - index - 1)
          }}
        >
          <ArrowLeftRight />
        </button>
        <button
          title="Chạy màu"
          className={layer.flow ? 'lit' : ''}
          disabled={!base.gradient}
          onClick={() => patch({ flow: !layer.flow })}
        >
          Chạy màu
        </button>
        <button
          disabled={!base.gradient}
          title="Bỏ gradient"
          onClick={() => {
            choose(0)
            update({ ...base, gradient: frame && layer.gradient ? [] : undefined })
          }}
        >
          Đặt lại
        </button>
      </div>
      <div className="fx-bar fx-time">
        <button
          className="prime"
          disabled={!frame && (time < tr.delay || tr.keys.length >= 32)}
          onClick={() => (frame ? store(tr.keys.filter((k) => k !== frame)) : addKey())}
        >
          <Diamond />
          {frame ? 'Xóa mốc' : 'Thêm mốc'}
        </button>
        <div
          className="fx-lane"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            seek((duration * (e.clientX - r.left)) / r.width)
          }}
        >
          <i style={{ left: (100 * time) / duration + '%' }} />
          {tr.keys.map((k) => {
            const t = tr.delay + k.at * duration
            return t > duration ? null : (
              <button
                title={'Mốc ' + t.toFixed(2) + ' s'}
                key={k.at}
                style={{
                  left: (100 * t) / duration + '%',
                  background: paint({ ...k, gradient: k.gradient ?? layer.gradient }),
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  seek(t)
                }}
              />
            )
          })}
        </div>
        <span>{time.toFixed(2)} s</span>
        <select
          aria-label="Chuyển màu"
          value={tr.transition}
          onChange={(e) =>
            patch({ track: { ...tr, transition: e.target.value as typeof tr.transition } })
          }
        >
          <option value="cross">Crossfade</option>
          <option value="fade">Fade</option>
          <option value="wipe">Wipe</option>
        </select>
      </div>
    </div>
  )
}
