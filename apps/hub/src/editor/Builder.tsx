/** @jsxImportSource ../locale */
import { useEffect, useState, useRef, useMemo } from 'react'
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
  reorder,
  dots,
  sequence,
  count,
  kinds,
  sides,
  label,
  uid,
  clamp,
  type Kind,
  cable,
  cablePreset,
  cableY,
  cablePhase,
  type CableSpec,
  type Zone,
  type Template,
  type Point,
} from './model'
import { steps } from './probe'
import { GripVertical, SlidersHorizontal, RotateCcw, ArrowLeft } from 'lucide-react'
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
export function Builder(props: Props) {
  return props.t.cable ? <CableBuilder {...props} /> : <FanBuilder {...props} />
}

function CableBuilder({ t, setT, led, add, newTemplate }: Props) {
  const s = t.cable!
  const [editing, shape] = useState(false)
  const span = s.span ?? 88
  const [tick, time] = useState(0)
  const [play, start] = useState(true)
  useEffect(() => {
    if (!play) return
    const id = setInterval(() => time((v) => v + 1), 1000 / 24)
    return () => clearInterval(id)
  }, [play])
  const update = (patch: Partial<CableSpec>) => setT(cable({ ...s, ...patch }, t.id, t.name))
  const total = s.leds * (s.wiring === 'parallel' ? 1 : s.lanes)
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
          <button aria-pressed={editing} onClick={() => shape(!editing)}>
            {editing ? 'Xong' : 'Uốn dây'}
          </button>
          <button onClick={() => start(!play)}>{play ? 'Tạm dừng' : 'Phát'} · Sao băng</button>
        </div>
        <div className="viewport gridpaper">
          <div
            className="fan-preview"
            style={{ width: 'min(86%,76vh)', height: 'auto', aspectRatio: '1' }}
          >
            <Face
              template={t}
              led={led}
              color={(d) => {
                const u = (tick / 44 + 1 - cablePhase(s, d)) % 1
                return (
                  'hsl(' +
                  (189 + 83 * Math.min(1, u * 2.5)) +
                  ' 100% ' +
                  (10 + 87 * Math.max(0, 1 - u * 2.2) ** 2) +
                  '%)'
                )
              }}
            />
            {editing &&
              [0, 1].map((i) => {
                const y = cableY(s, (i + 1) / 3)
                const move = (v: number) => {
                  const values: [number, number] = [
                    Math.round(cableY(s, 1 / 3)),
                    Math.round(cableY(s, 2 / 3)),
                  ]
                  values[i] = clamp(Math.round(v), -20, 20)
                  update({ handles: values })
                }
                return (
                  <button
                    key={i}
                    className="cable-grip"
                    aria-label={'Điểm uốn ' + (i + 1)}
                    title="Kéo lên xuống hoặc dùng phím mũi tên"
                    style={{ left: 50 + span * ((i + 1) / 3 - 0.5) + '%', top: 50 + y + '%' }}
                    onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                    onPointerMove={(e) => {
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        const r = e.currentTarget.parentElement!.getBoundingClientRect()
                        move((100 * (e.clientY - r.top)) / r.height - 50)
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                        e.preventDefault()
                        move(y + (e.key === 'ArrowUp' ? -1 : 1))
                      }
                    }}
                  >
                    {i + 1}
                  </button>
                )
              })}
          </div>
        </div>
      </section>
      <div className="inspector">
        <div className="scroll">
          <div className="line">
            <h2>Dây nguồn</h2>
            <button title="Mẫu quạt mới" onClick={newTemplate}>
              <Plus /> Quạt
            </button>
          </div>
          <div className="cable-presets">
            {([24, 8, 16] as const).map((pin) => (
              <button
                key={pin}
                title={pin === 8 ? 'Dây nguồn VGA' : pin === 16 ? 'VGA 16-pin' : 'Main 24-pin'}
                onClick={() => setT(cablePreset(pin))}
              >
                {pin === 24 ? 'Main' : 'VGA'} {pin}p
              </button>
            ))}
          </div>
          <div style={{ display: 'grid', gap: 12, padding: '12px 0', fontSize: 13 }}>
            <small>Mẫu minh họa · Số chân nguồn không quyết định số LED.</small>
            <label>
              <span className="line">
                Chiều dài <b>{Math.round((span / 88) * 100)}%</b>
              </span>
              <input
                aria-label="Chiều dài dây"
                style={{ width: '100%', accentColor: '#a282ff' }}
                type="range"
                min={40}
                max={88}
                value={span}
                onChange={(e) => update({ span: +e.target.value })}
              />
            </label>
            {s.handles && (
              <button onClick={() => update({ handles: undefined })}>Khôi phục đường cong</button>
            )}
            {(
              [
                ['lanes', 'Số dải', 1, 12],
                ['leds', 'LED mỗi dải', 4, 60],
                ['bend', 'Độ cong', -25, 25],
              ] as const
            ).map(([key, title, min, max]) => (
              <label key={key}>
                <span className="line">
                  {title}
                  <b>{s[key]}</b>
                </span>
                <input
                  style={{ width: '100%', accentColor: '#a282ff' }}
                  type="range"
                  min={min}
                  max={max}
                  value={s[key]}
                  onChange={(e) =>
                    update({ [key]: +e.target.value, ...(key === 'bend' ? { handles: undefined } : {}) })
                  }
                />
              </label>
            ))}
            <select
              aria-label="Cách nối dải"
              value={s.wiring}
              onChange={(e) => update({ wiring: e.target.value as CableSpec['wiring'] })}
            >
              <option value="forward">Nối tiếp · Cùng chiều</option>
              <option value="snake">Nối tiếp · Zíc zắc</option>
              <option value="parallel">Song song · Chung tín hiệu</option>
            </select>
            <label>
              <input
                type="checkbox"
                checked={s.cascade && s.wiring !== 'parallel'}
                disabled={s.wiring === 'parallel'}
                onChange={(e) => update({ cascade: e.target.checked })}
              />{' '}
              Lệch pha giữa các dải
            </label>
            <div style={{ color: '#a8a6bd', lineHeight: 1.65 }}>
              Bản xem thử · 24 FPS
              <br />
              Sau khi thêm, chọn Studio → Fan Collection → Cables để áp dụng hiệu ứng.{' '}
              {s.wiring === 'parallel' ? 'Các dải lặp cùng màu từng LED.' : ''}
            </div>
          </div>
        </div>
        <div className="bottom">
          <div className="line" style={{ color: total > 120 ? '#ff8491' : undefined }}>
            {s.lanes * s.leds} LED · {total} địa chỉ {total > 120 ? '· Vượt 120' : ''}
          </div>
          <button
            className="prime wide"
            disabled={total > 120 || !t.name.trim()}
            onClick={() => add(1, 0, false)}
          >
            Thêm vào sơ đồ <ArrowRight />
          </button>
        </div>
      </div>
    </>
  )
}
function FanBuilder({ t, led, setT, add, newTemplate }: Props) {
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
  const [calibrate, setup] = useState(false),
    [group, groupBy] = useState(false),
    [over, hover] = useState(-1)
  const list = useMemo(() => steps(t, group), [t, group])
  const activeRow = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (calibrate) activeRow.current?.scrollIntoView({ block: 'nearest' })
  }, [calibrate, scan, group])
  const current = list[scan]
  const lit = new Set(current?.addresses)
  const active = dots(t).find((d) => !d.z.link && lit.has(d.address))?.z
  const update = (arr: Zone[], reset = false) => {
    const next = cleanLinks({ ...t, zones: arr })
    setT({ ...next, order: t.order && !reset ? sequence(next) : undefined })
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
    update(arr, true)
  }
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => scanTo((i) => (i + 1) % list.length), 900)
    return () => clearInterval(id)
  }, [running, list.length])
  function select(i: number) {
    run(false)
    scanTo(i)
  }
  function mode(v: boolean) {
    groupBy(v)
    select(0)
  }
  function drag(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return
    if (group) {
      const rows = list.slice()
      rows.splice(to, 0, rows.splice(from, 1)[0])
      const keys = sequence(t)
      setT({ ...t, order: rows.flatMap((r) => r.addresses.map((i) => keys[i])) })
    } else setT(reorder(t, from, to))
    hover(-1)
    select(to)
  }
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
          <small>
            {info
              ? t.order
                ? info.n + ' LED · đã sắp xếp'
                : 'LED ' + (info.start + 1) + '–' + (info.start + info.n)
              : 'Đang tắt'}
          </small>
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
                  ? lit.has(d.address)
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
                if (calibrate || scan >= 0)
                  select(list.findIndex((v) => v.addresses.includes(d.address)))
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
                ? (group ? 'Vùng ' : 'LED ') +
                  (scan + 1) +
                  ' / ' +
                  list.length +
                  ' · ' +
                  current.name +
                  (dots(t).some((d) => d.z.link && lit.has(d.address)) ? ' · Chung địa chỉ' : '')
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
        <div className={calibrate ? 'scroll map-edit' : 'scroll'}>
          {calibrate ? (
            <div className="calibration">
              <div className="line">
                <h2>Hiệu chỉnh</h2>
                <button
                  title="Về vùng LED"
                  onClick={() => {
                    setup(false)
                    groupBy(false)
                    select(-1)
                  }}
                >
                  <ArrowLeft /> Vùng LED
                </button>
              </div>
              <div className="switch pair">
                {['Từng LED', 'Theo vùng'].map((n, i) => (
                  <button key={n} className={group === !!i ? 'chosen' : ''} onClick={() => mode(!!i)}>
                    {n}
                  </button>
                ))}
              </div>
              <div className="line scan">
                <button
                  title="Bước trước"
                  onClick={() => select((scan + list.length - 1) % list.length)}
                >
                  −
                </button>
                <button className="lit" onClick={() => run(!running)}>
                  {running ? 'Tạm dừng' : 'Chạy tiếp'}
                </button>
                <button title="Bước sau" onClick={() => select((scan + 1) % list.length)}>
                  +
                </button>
              </div>
              <p className="hint">
                Kéo thả để đổi thứ tự. Chọn một điểm trên quạt để tìm địa chỉ. Các vùng chung nguồn sáng
                cùng nhau.
              </p>
              <div className="line">
                <b>
                  {group ? 'Vùng' : 'LED'} {scan + 1} / {list.length}
                </b>
                <button
                  title="Khôi phục thứ tự mặc định"
                  disabled={!t.order}
                  onClick={() => {
                    setT({ ...t, order: undefined })
                    select(0)
                  }}
                >
                  <RotateCcw /> Mặc định
                </button>
              </div>
              <div className="mapping-list">
                {list.map((row, i) => (
                  <div
                    key={i}
                    ref={i === scan ? activeRow : null}
                    draggable
                    className={
                      'mapping-row ' + (scan === i ? 'current ' : '') + (over === i ? 'target' : '')
                    }
                    onDragStart={(e) => {
                      run(false)
                      e.dataTransfer.setData('application/x-luma-led', String(i))
                    }}
                    onDragOver={(e) => {
                      e.preventDefault()
                      hover(i)
                    }}
                    onDragEnd={() => hover(-1)}
                    onDrop={(e) => {
                      e.preventDefault()
                      const src = e.dataTransfer.getData('application/x-luma-led')
                      if (/^\d+$/.test(src)) drag(+src, i)
                    }}
                  >
                    <button onClick={() => select(i)} title={row.name}>
                      <GripVertical />
                      <b>{i + 1}</b>
                      <span>{row.name}</span>
                    </button>
                    <button title="Dịch lên" disabled={!i} onClick={() => drag(i, i - 1)}>
                      <ArrowUp />
                    </button>
                    <button
                      title="Dịch xuống"
                      disabled={i === list.length - 1}
                      onClick={() => drag(i, i + 1)}
                    >
                      <ArrowDown />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="line">
                <h2>Vùng LED</h2>

                <button title="Cover dây nguồn" onClick={() => setT(cable())}>
                  Dây nguồn
                </button>
                <button title="Mẫu quạt mới" onClick={newTemplate}>
                  <Plus />
                </button>
              </div>
              <div className="fan-spec">
                <label>
                  Cánh
                  <select
                    disabled={t.frame === 'photo'}
                    aria-label="Số cánh"
                    value={t.blades ?? 9}
                    onChange={(e) => setT({ ...t, blades: +e.target.value })}
                  >
                    {Array.from({ length: 9 }, (_, i) => (
                      <option key={i}>{i + 5}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Khung
                  <select
                    aria-label="Kiểu khung"
                    value={t.frame ?? 'square'}
                    onChange={(e) => setT({ ...t, frame: e.target.value as Template['frame'] })}
                  >
                    <option value="square">Vuông</option>
                    <option value="round">Tròn</option>
                    <option value="photo">Ảnh</option>
                  </select>
                </label>
                <label>
                  Trục
                  <select
                    disabled={t.frame === 'photo'}
                    aria-label="Cỡ trục"
                    value={t.core ?? 12}
                    onChange={(e) => setT({ ...t, core: +e.target.value })}
                  >
                    {[8, 9, 10, 11, 12, 13, 14].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                className="wide lit"
                disabled={!!path || !total}
                onClick={() => {
                  view(0)
                  setup(true)
                  mode(false)
                }}
              >
                <SlidersHorizontal />
                Hiệu chỉnh thứ tự
              </button>
              {t.order && (
                <small className="order-info">
                  Đã sắp xếp riêng. Nút lên/xuống của vùng sẽ đặt lại thứ tự.
                </small>
              )}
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
                          <input
                            type="checkbox"
                            checked={z.on}
                            onChange={() => patch(z, { on: !z.on })}
                          />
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
            </>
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
