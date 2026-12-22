import { useEffect, useState } from 'react'
import {
  Circle,
  CircleDot,
  Orbit,
  RotateCw,
  FlipHorizontal,
  SquareDashed,
  Plus,
  Minus,
  ChevronDown,
  ChevronUp,
  Activity,
  ArrowRight,
  Check,
  Trash2,
  PenLine,
  ArrowUp,
  ArrowDown,
  Shuffle,
  Layers,
  Undo2,
  X,
} from 'lucide-react'
import {
  addressMap,
  cleanLinks,
  count,
  kinds,
  sides,
  label,
  uid,
  clamp,
  type Kind,
  type Zone,
  type Template,
  type Point,
} from './model'
import { Face } from './Face'
const features = ['hub', 'under', 'outer', 'mirror', 'rail'] as const
const icons = [Circle, CircleDot, Orbit, Layers, SquareDashed]
type Props = {
  t: Template
  led: boolean
  setT: (t: Template) => void
  add: (n: number, a: number, flip: boolean) => void
  newTemplate: () => void
}
export function Builder({ t, led, setT, add, newTemplate }: Props) {
  const [face, view] = useState(0),
    [angle, turn] = useState(0),
    [zoom, scale] = useState(1),
    [flip, invert] = useState(false)
  const [amount, amountTo] = useState(3),
    [opened, expand] = useState(''),
    [path, draw] = useState<Point[] | null>(null)
  const [scan, scanTo] = useState(-1),
    [running, run] = useState(false)
  const { zones, total } = addressMap(t)
  const active = zones.find((z) => scan >= z.start && scan < z.start + z.n)
  const update = (arr: Zone[]) => {
    setT(cleanLinks({ ...t, zones: arr }))
    scanTo(-1)
    run(false)
  }
  function patch(z: Zone, change: Partial<Zone>) {
    update(t.zones.map((a) => (a === z ? { ...a, ...change } : a)))
  }
  function move(z: Zone, dir: number) {
    const arr = t.zones.slice(),
      i = arr.indexOf(z)
    let j = i + dir
    while (arr[j] && !arr[j].on) j += dir
    if (!arr[j]) return
    arr.splice(i, 1)
    arr.splice(j, 0, z)
    update(arr)
  }
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => scanTo((i) => (i + 1) % total), 550)
    return () => clearInterval(id)
  }, [running, total])
  function toggle(kind: Kind, value: boolean) {
    update(t.zones.map((z) => (z.kind === kind ? { ...z, on: value } : z)))
  }
  function startDraw() {
    view(0)
    turn(0)
    invert(false)
    scale(1)
    draw([])
    run(false)
    scanTo(-1)
  }
  function finish() {
    if (!path || path.length < 2) return
    const id = uid()
    update([...t.zones, { id, kind: 'custom', path, n: 8, on: true, reverse: false, side: -1 }])
    draw(null)
    expand(id)
  }
  function editZone(z: Zone) {
    const info = zones.find((a) => a.id === z.id)
    return (
      <div key={z.id} className="z-edit">
        <div className="line">
          <b>{label(z)}</b>
          <small>{info ? 'LED ' + (info.start + 1) + '–' + (info.start + info.n) : 'Đang tắt'}</small>
        </div>
        <div className="line">
          <button
            title="Giảm số bóng"
            disabled={!!z.link || z.n <= 1}
            onClick={() => patch(z, { n: z.n - 1 })}
          >
            <Minus />
          </button>
          <input
            type="number"
            aria-label="Số LED"
            value={info?.n ?? z.n}
            min="1"
            max="120"
            disabled={!!z.link}
            onChange={(e) => patch(z, { n: clamp(Math.round(+e.target.value), 1, 120) })}
          />
          <button
            title="Tăng số bóng"
            disabled={!!z.link || z.n >= 120}
            onClick={() => patch(z, { n: z.n + 1 })}
          >
            <Plus />
          </button>
          <button
            title="Đảo thứ tự"
            className={z.reverse ? 'lit' : ''}
            onClick={() => patch(z, { reverse: !z.reverse })}
          >
            <Shuffle />
          </button>
          <button
            title="Lên trước"
            disabled={!z.on || !t.zones.slice(0, t.zones.indexOf(z)).some((a) => a.on)}
            onClick={() => move(z, -1)}
          >
            <ArrowUp />
          </button>
          <button
            title="Xuống sau"
            disabled={!z.on || !t.zones.slice(t.zones.indexOf(z) + 1).some((a) => a.on)}
            onClick={() => move(z, 1)}
          >
            <ArrowDown />
          </button>
        </div>
        <select
          aria-label="Nguồn địa chỉ"
          value={z.link || ''}
          onChange={(e) => patch(z, { link: e.target.value || undefined })}
        >
          <option value="">Địa chỉ riêng</option>
          {t.zones
            .filter((a) => a.on && a !== z && !a.link)
            .map((a) => (
              <option key={a.id} value={a.id}>
                Chung · {label(a)}
              </option>
            ))}
        </select>
      </div>
    )
  }
  return (
    <>
      <section className="desk builder">
        <div className="builder-head line">
          <label>
            <input
              aria-label="Tên mẫu"
              maxLength={38}
              value={t.name}
              onChange={(e) => setT({ ...t, name: e.target.value })}
            />
            <PenLine />
          </label>
          <div className="switch">
            {['Mặt trước', 'Mặt bên', 'Mặt sau'].map((v, i) => (
              <button
                disabled={!!path}
                key={i}
                className={face === i ? 'chosen' : ''}
                onClick={() => view(i)}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
        <div className="viewport gridpaper">
          <div
            className={
              'fan-preview ' + (path ? 'sketch' : '') + (face === 0 && !led && !path ? ' tilt' : '')
            }
            style={{
              transform: 'scale(' + zoom + ') rotate(' + angle + 'deg) scaleX(' + (flip ? -1 : 1) + ')',
            }}
          >
            <Face
              template={t}
              led={led}
              side={face === 1}
              back={face === 2}
              active={active?.id}
              color={(d) =>
                scan >= 0
                  ? d.address === scan
                    ? '#75fff3'
                    : '#29293d'
                  : d.z.kind === 'hub'
                    ? '#18fce0'
                    : d.z.kind === 'under'
                      ? '#60c9ff'
                      : d.z.kind === 'rail'
                        ? '#bf58ff'
                        : d.z.kind === 'custom'
                          ? '#ff9a55'
                          : '#8747ff'
              }
              onDot={(d) => {
                expand(d.z.kind === 'custom' ? d.z.id : d.z.kind)
                if (scan >= 0) {
                  run(false)
                  scanTo(d.address)
                }
              }}
            />
            {path && (
              <svg
                className="trace"
                viewBox="0 0 100 100"
                onPointerDown={(e) => {
                  const b = e.currentTarget.getBoundingClientRect()
                  draw([
                    ...path,
                    { x: (100 * (e.clientX - b.x)) / b.width, y: (100 * (e.clientY - b.y)) / b.height },
                  ])
                }}
              >
                <polyline
                  points={path.map((p) => p.x + ',' + p.y).join(' ')}
                  stroke="#ffaf44"
                  strokeWidth=".6"
                  fill="none"
                />
                {path.map((p, i) => (
                  <circle key={i} cx={p.x} cy={p.y} r="1" fill="#ffaf44" />
                ))}
              </svg>
            )}
          </div>
          <div className="readout">
            {path
              ? 'Bấm để đặt các điểm trên dải'
              : active
                ? 'LED ' +
                  (scan + 1) +
                  ' · ' +
                  zones
                    .filter((z) => scan >= z.start && scan < z.start + z.n)
                    .map(label)
                    .join(' + ')
                : total + ' địa chỉ LED'}
          </div>
          <div className="floatbar">
            {path ? (
              <>
                <button onClick={() => draw(path.slice(0, -1))}>
                  <Undo2 />
                  Lùi
                </button>
                <button onClick={() => draw(null)}>
                  <X />
                  Hủy
                </button>
                <button className="prime" disabled={path.length < 2} onClick={finish}>
                  <Check />
                  Xong
                </button>
              </>
            ) : (
              <>
                <button onClick={() => turn((angle + 90) % 360)}>
                  <RotateCw /> Xoay 90°
                </button>
                <button className={flip ? 'lit' : ''} onClick={() => invert(!flip)}>
                  <FlipHorizontal /> Lật mặt
                </button>
                <i />
                <button title="Thu nhỏ" onClick={() => scale(Math.max(0.5, zoom - 0.1))}>
                  <Minus />
                </button>
                <button onClick={() => scale(1)}>{Math.round(zoom * 100)}%</button>
                <button title="Phóng to" onClick={() => scale(Math.min(1.35, zoom + 0.1))}>
                  <Plus />
                </button>
              </>
            )}
          </div>
        </div>
      </section>
      <div className="inspector">
        <div className="scroll">
          <div className="line">
            <h2>Vùng LED</h2>
            <button title="Mẫu quạt mới" onClick={newTemplate}>
              <Plus />
            </button>
          </div>
          <div className="blocks">
            {features.map((kind, i) => {
              const Icon = icons[i],
                rows = t.zones.filter((z) => z.kind === kind),
                on = rows.some((z) => z.on),
                open = opened === kind
              return (
                <div key={kind}>
                  <div className="line opt">
                    <label>
                      <input type="checkbox" checked={on} onChange={() => toggle(kind, !on)} />
                      <Icon />
                      {kinds[kind]}
                    </label>
                    <button
                      title={'Thiết lập ' + kinds[kind]}
                      className="sub"
                      onClick={() => expand(open ? '' : kind)}
                    >
                      {open ? <ChevronUp /> : <ChevronDown />}
                    </button>
                  </div>
                  {on && rows.length > 1 && (
                    <div className="edges">
                      {rows.map((z) => (
                        <label key={z.id}>
                          <input
                            type="checkbox"
                            checked={z.on}
                            onChange={() => patch(z, { on: !z.on })}
                          />
                          {sides[z.side]}
                        </label>
                      ))}
                    </div>
                  )}
                  {open && rows.map(editZone)}
                </div>
              )
            })}
            {t.zones
              .filter((z) => z.kind === 'custom')
              .map((z, i) => (
                <div key={z.id}>
                  <div className="line opt">
                    <label>
                      <input type="checkbox" checked={z.on} onChange={() => patch(z, { on: !z.on })} />
                      Dải tự vẽ {i + 1}
                    </label>
                    <button title="Sửa" onClick={() => expand(opened === z.id ? '' : z.id)}>
                      <ChevronDown />
                    </button>
                    <button title="Xóa dải" onClick={() => update(t.zones.filter((a) => a !== z))}>
                      <Trash2 />
                    </button>
                  </div>
                  {opened === z.id && editZone(z)}
                </div>
              ))}
          </div>
          {opened && (
            <small className="order-info">Thứ tự • {zones.map((z) => label(z)).join(' → ')}</small>
          )}
          <button className="wide dashed" disabled={!!path} onClick={startDraw}>
            <Plus />
            Vẽ dải tùy chỉnh
          </button>
          <hr />
          <button
            disabled={!!path || !total}
            className={'wide ' + (scan >= 0 ? 'lit' : '')}
            onClick={() => {
              scanTo(scan < 0 ? 0 : -1)
              run(scan < 0)
              view(0)
            }}
          >
            <Activity />
            {scan < 0 ? 'Dò thứ tự LED' : 'Kết thúc dò'}
          </button>
          {scan >= 0 && (
            <div className="line scan">
              <button
                onClick={() => {
                  run(false)
                  scanTo((scan + total - 1) % total)
                }}
              >
                −
              </button>
              <button onClick={() => run(!running)}>{running ? 'Tạm dừng' : 'Chạy tiếp'}</button>
              <button
                onClick={() => {
                  run(false)
                  scanTo((scan + 1) % total)
                }}
              >
                +
              </button>
            </div>
          )}
        </div>
        <div className="bottom">
          <div className="line">
            <b>Số quạt</b>
            <div className="switch">
              <button aria-label="Bớt quạt" disabled={amount <= 1} onClick={() => amountTo(amount - 1)}>
                <Minus />
              </button>
              <span>{amount}</span>
              <button
                aria-label="Thêm một quạt"
                disabled={amount >= 12}
                onClick={() => amountTo(amount + 1)}
              >
                <Plus />
              </button>
            </div>
          </div>
          <button
            disabled={!total || !!path}
            className="prime wide"
            onClick={() => add(amount, angle, flip)}
          >
            Thêm vào sơ đồ <ArrowRight />
          </button>
        </div>
      </div>
    </>
  )
}
