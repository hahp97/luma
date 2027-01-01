/** @jsxImportSource ../../hub/src/locale */
import { ArrowDown, ArrowUp, ArrowLeftRight, RotateCcw, Check } from 'lucide-react'
import type { RelayStep, Segment } from '../../../packages/device-sdk/src/relay'
import type { Scene } from '../../hub/src/editor/model'
import { model } from '../../hub/src/editor/model'
import './relay.css'
import { RouteLibrary } from './RouteLibrary'

export type Stop = Segment & { kind: 'wire' | 'fan'; x: number; y: number; name: string; port: number }
export function stops(scene: Scene, segments: Segment[]): Stop[] {
  return segments.flatMap((segment) => {
    const i = scene.fans.findIndex((f) => f.id === segment.id)
    if (i < 0) return []
    const f = scene.fans[i]
    return [
      {
        ...segment,
        kind: model(scene, f).cable ? ('wire' as const) : ('fan' as const),
        x: f.x + f.size / 2,
        y: f.y + f.size / 2,
        port: f.port + 1,
        name: (model(scene, f).cable ? 'Dây ' : 'Quạt ') + (i + 1),
      },
    ]
  })
}
export function RouteMap({
  route,
  focus,
  scale,
  x,
  y,
}: {
  route: Stop[]
  focus: string
  scale: number
  x: number
  y: number
}) {
  const centers = route.map((p) => ({ x: x + p.x * scale, y: y + p.y * scale }))
  return (
    <div className="relay-map" aria-hidden>
      <svg className="trace" width="100%" height="100%">
        {centers.slice(1).map((p, i) => (
          <line
            key={i}
            x1={centers[i].x}
            y1={centers[i].y}
            x2={p.x}
            y2={p.y}
            stroke={i === 0 ? '#64f8df' : '#c3adff'}
            strokeDasharray="5 5"
            strokeWidth={2}
          />
        ))}
      </svg>
      {centers.map((p, i) => (
        <b
          key={route[i].id}
          className={route[i].id === focus ? 'focus' : ''}
          style={{ left: p.x, top: p.y }}
        >
          {i + 1}
          {route[i].reverse ? '↶' : ''}
        </b>
      ))}
    </div>
  )
}
export function RelayPanel({
  route,
  focus,
  highlight,
  change,
  done,
  custom,
  missing,
  backwards,
}: {
  route: Stop[]
  focus: string
  highlight: (id: string) => void
  change: (value?: RelayStep[]) => void
  done: () => void
  custom: boolean
  missing: number
  backwards: boolean
}) {
  function move(i: number, to: number) {
    const next = route.slice()
    next.splice(to, 0, ...next.splice(i, 1))
    change(next)
  }
  return (
    <section className="relay-panel">
      <div className="relay-head">
        <h3>Đường chạy Relay</h3>
        <button className="prime" onClick={done}>
          <Check /> Xong
        </button>
      </div>
      <p>
        {route.length} thiết bị · {route.reduce((n, s) => n + s.indices.length, 0)} địa chỉ ·{' '}
        {backwards ? 'Chạy ngược' : 'Chạy thuận'}
      </p>
      <RouteLibrary route={route} change={change} />
      <div className="relay-actions">
        <button
          disabled={!route.length}
          onClick={() => change(route.slice().sort((a, b) => a.x - b.x || a.y - b.y))}
        >
          Trái → phải
        </button>
        <button
          disabled={!route.length}
          onClick={() => change(route.slice().sort((a, b) => a.y - b.y || a.x - b.x))}
        >
          Trên ↓ dưới
        </button>
        <button title="Khôi phục Relay mặc định" disabled={!custom} onClick={() => change()}>
          <RotateCcw />
        </button>
      </div>
      {missing > 0 && (
        <p role="status">{missing} thiết bị ngoài phạm vi hiện tại. Chỉnh tuyến sẽ bỏ các mục này.</p>
      )}
      {!route.length && <p>Chọn vùng có thiết bị đã gán cổng để xếp thứ tự.</p>}
      {route.map((s, i) => (
        <div
          className={'relay-entry' + (focus === s.id ? ' focus' : '')}
          key={s.id}
          onMouseEnter={() => highlight(s.id)}
          onMouseLeave={() => highlight('')}
          onFocus={() => highlight(s.id)}
          onBlur={() => highlight('')}
        >
          <b>{i + 1}</b>
          <span>
            {s.name}
            <small>
              Cổng {s.port} · {s.indices.length} LED
            </small>
          </span>
          <button
            title={'Đảo chiều LED ' + (i + 1)}
            aria-pressed={s.reverse}
            onClick={() => change(route.map((r) => (r === s ? { ...r, reverse: !r.reverse } : r)))}
          >
            <ArrowLeftRight />
          </button>
          <button title={'Đưa lên ' + (i + 1)} disabled={i === 0} onClick={() => move(i, i - 1)}>
            <ArrowUp />
          </button>
          <button
            title={'Đưa xuống ' + (i + 1)}
            disabled={i === route.length - 1}
            onClick={() => move(i, i + 1)}
          >
            <ArrowDown />
          </button>
        </div>
      ))}
      <p>
        Chọn thiết bị trên sơ đồ để đưa lên đầu. Các nhánh chung tín hiệu đi theo nguồn. Nút ⇄ đảo thứ tự
        LED trong một thiết bị.
      </p>
    </section>
  )
}
