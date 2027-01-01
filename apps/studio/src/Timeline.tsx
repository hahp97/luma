/** @jsxImportSource ../../hub/src/locale */
import { paint } from '../../../packages/device-sdk/src/gradient'
import { emptyTrack, type Track, type Key } from '../../../packages/device-sdk/src/timeline'
import type { Layer, StudioConfig } from '../../../packages/device-sdk/src/studio'
import './timeline.css'

type Props = {
  config: StudioConfig
  layer: Layer
  time: number
  select: (id: string) => void
  seek: (t: number) => void
  change: (t: Track | undefined) => void
}
export function Timeline({ config, layer, time, select, seek, change }: Props) {
  const tr = layer.track ?? emptyTrack(),
    duration = config.duration
  const at = Math.round(Math.max(0, (time - tr.delay) / duration) * 10000) / 10000
  const key = time < tr.delay ? undefined : tr.keys.find((k) => Math.abs(k.at - at) < 0.00005)
  const store = (k: Key) =>
    change({ ...tr, keys: [...tr.keys.filter((x) => x !== key), k].sort((a, b) => a.at - b.at) })
  function number(label: string, prop: 'delay' | 'stagger', max: number) {
    return (
      <label>
        {label}
        <input
          type="number"
          step=".05"
          min={0}
          max={max}
          key={layer.id + prop + tr[prop]}
          defaultValue={tr[prop]}
          onBlur={(e) => {
            const v = Math.min(max, Math.max(0, Number(e.target.value) || 0))
            e.target.value = String(v)
            if (v !== tr[prop]) change({ ...tr, [prop]: v })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
      </label>
    )
  }
  return (
    <div className="tracks">
      <div className="tracklist">
        {config.layers.map((l) => (
          <div key={l.id} className={'track ' + (l.id === layer.id ? 'current' : '')}>
            <button translate="no" onClick={() => select(l.id)}>{l.name}</button>
            <div
              className="lane"
              onClick={(e) => {
                select(l.id)
                const r = e.currentTarget.getBoundingClientRect()
                seek(((e.clientX - r.left) / r.width) * duration)
              }}
            >
              <div
                className="clip"
                style={{
                  left: Math.min(100, ((l.track?.delay ?? 0) * 100) / duration) + '%',
                  background: l.gradient
                    ? paint(l)
                    : 'linear-gradient(90deg,' + l.colorA + '80,' + l.colorB + '45)',
                }}
              />
              <i style={{ left: (time * 100) / duration + '%' }} />
              {l.track?.keys.map((k) => {
                const t = k.at * duration + l.track!.delay
                return t > duration ? null : (
                  <button
                    className="diamond"
                    style={{ left: (t * 100) / duration + '%', background: k.colorA }}
                    title={t.toFixed(2) + ' s'}
                    key={k.at}
                    onClick={(e) => {
                      e.stopPropagation()
                      select(l.id)
                      seek(t)
                    }}
                  />
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="tracktools">
        {number('Trễ (s)', 'delay', duration)}
        {number('Lệch/quạt', 'stagger', 5)}
        <select
          aria-label="Chuyển cảnh"
          value={tr.transition}
          onChange={(e) => change({ ...tr, transition: e.target.value as Track['transition'] })}
        >
          <option value="cross">Crossfade</option>
          <option value="fade">Fade</option>
          <option value="wipe">Wipe</option>
        </select>
        <select
          aria-label="Sự kiện lớp"
          value={tr.event}
          onChange={(e) => change({ ...tr, event: +e.target.value })}
        >
          {['Luôn phát', 'Bật PC', 'Tắt PC', 'Ngủ', 'Đánh thức'].map((s, i) => (
            <option key={i} value={i}>
              {s}
            </option>
          ))}
        </select>
        <button title="Xóa hoạt ảnh lớp" onClick={() => change(undefined)} disabled={!layer.track}>
          Đặt lại
        </button>
      </div>
      <div className="tracktools">
        <strong>{time.toFixed(2)} s</strong>
        {key ? (
          <>
            <input
              type="color"
              aria-label="Màu đầu mốc"
              value={key.colorA}
              onChange={(e) => store({ ...key, colorA: e.target.value })}
            />
            <input
              type="color"
              aria-label="Màu cuối mốc"
              value={key.colorB}
              onChange={(e) => store({ ...key, colorB: e.target.value })}
            />
            <label>
              Sáng {Math.round(key.opacity * 100)}%
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(key.opacity * 100)}
                onChange={(e) => store({ ...key, opacity: +e.target.value / 100 })}
              />
            </label>
            <label>
              {key.speed.toFixed(1)}×
              <input
                type="range"
                min={0.1}
                max={5}
                step={0.1}
                value={key.speed}
                onChange={(e) => store({ ...key, speed: +e.target.value })}
              />
            </label>
            <button onClick={() => change({ ...tr, keys: tr.keys.filter((k) => k !== key) })}>
              Xóa mốc
            </button>
          </>
        ) : (
          <>
            <button
              className="prime"
              disabled={time < tr.delay || tr.keys.length >= 32}
              onClick={() => {
                seek(time)
                store({
                  at,
                  gradient: layer.gradient,
                  colorA: layer.colorA,
                  colorB: layer.colorB,
                  speed: layer.speed,
                  opacity: layer.opacity,
                })
              }}
            >
              + Thêm mốc
            </button>
            <span>
              {tr.keys.length}/32 ·{' '}
              {time < tr.delay ? 'Chưa tới đầu lớp' : 'Chọn vị trí trên dải để tua'}
            </span>
          </>
        )}
      </div>
    </div>
  )
}
