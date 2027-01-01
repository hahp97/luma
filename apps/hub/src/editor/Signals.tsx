/** @jsxImportSource ../locale */
import { useState, useEffect, useMemo } from 'react'
import {
  Network,
  ArrowRight,
  Undo2,
  Redo2,
  Activity,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Unplug,
  PenLine,
} from 'lucide-react'
import { model, ports, route, count, project, channel, type Fan, type Scene, type Wiring } from './model'
import { steps, probeFrame } from './probe'
import { Face } from './Face'
import { send, hex } from '../../../../packages/ui/src'

type Props = {
  scene: Scene
  led: boolean
  ids: string[]
  pick: (ids: string[]) => void
  commit: (s: Scene) => boolean
  undo: () => void
  redo: () => void
  canBack: boolean
  canNext: boolean
  edit: (id: string) => void
  notify: (message: string) => void
  studioActive: boolean
  frame: number[][]
}
const pad = (n: number) => String(n).padStart(2, '0')
const modes = { series: 'Nối tiếp', parallel: 'Song song', mirror: 'Mirror' }
function wiring(selection: Fan[]): Wiring {
  const [source, ...others] = selection
  if (!others.length || others.some((f) => f.source !== source.id)) return 'series'
  return others.every((f) => f.mirrored) ? 'mirror' : 'parallel'
}
export function Signals({
  scene: s,
  led,
  ids,
  pick,
  commit,
  undo,
  redo,
  canBack,
  canNext,
  edit,
  notify,
  frame,
  studioActive,
}: Props) {
  const fans = s.fans
  const selected = ids.flatMap((id) => fans.filter((f) => f.id === id))
  const first = selected[0]
  const number = (f: Fan) => pad(fans.indexOf(f) + 1)
  const size = (f: Fan) => count(model(s, f))
  const [port, setPort] = useState(Math.max(0, first?.port ?? 0)),
    [start, setStart] = useState(String((first?.start ?? 0) + 1))
  const [mode, setMode] = useState<Wiring>(() => wiring(selected))
  const [group, byZone] = useState(true),
    [index, step] = useState(0),
    [live, probe] = useState(false),
    [auto, play] = useState(false),
    [bright, light] = useState(true)
  const entries = useMemo(() => (first ? steps(model(s, first), group) : []), [s, first, group])
  const current = entries[index] ?? entries[0]
  const scanning = !!first && first.port >= 0 && live && !!current
  function stop() {
    probe(false)
    play(false)
    light(true)
    step(0)
  }
  function choose(f: Fan, extend = false) {
    stop()
    const next = extend
      ? selected.includes(f)
        ? selected.filter((a) => a !== f)
        : [...selected, f]
      : [f]
    pick(next.map((a) => a.id))
    const lead = next[0]
    setPort(Math.max(0, lead?.port ?? 0))
    setStart(String((lead?.start ?? 0) + 1))
    setMode(wiring(next))
  }
  function apply(detach = false) {
    try {
      const out = route(
        s,
        selected.map((f) => f.id),
        detach ? 'series' : mode,
        detach ? -1 : port,
        Number(start) - 1,
      )
      stop()
      if (detach) setMode('series')
      if (commit(out))
        notify(
          detach ? 'Đã bỏ gán' : 'Đã nối ' + selected.length + ' thiết bị vào cổng ' + pad(port + 1),
        )
    } catch (e) {
      notify((e as Error).message)
    }
  }
  useEffect(() => {
    if (!scanning) return
    light(true)
    const timer = setInterval(() => light((v) => !v), 650)
    return () => clearInterval(timer)
  }, [scanning, index, group, auto])
  useEffect(() => {
    if (!scanning || !auto) return
    const timer = setInterval(() => step((i) => (i + 1) % entries.length), 1300)
    return () => clearInterval(timer)
  }, [scanning, auto, entries.length])
  const test = useMemo(
    () => (scanning ? probeFrame(s, first, current.addresses, bright) : null),
    [s, first, current, scanning, bright],
  )
  useEffect(() => {
    if (!test) return
    void send({ op: 'preview', probe: true, value: test }).catch(() => {
      probe(false)
      play(false)
      notify('Không thể dò trên hub ảo')
    })
  }, [test])
  useEffect(() => {
    if (!scanning) return
    return () => {
      void send({ op: 'preview', value: null })
    }
  }, [scanning])
  const example = useMemo(() => project(s, 0), [s])
  const image = test ?? (studioActive || s.effect === 'rgb' ? frame : example)
  const used = (p: number) =>
    fans.filter((f) => f.port === p && !f.source).sort((a, b) => a.start - b.start)
  const cost = first ? (mode === 'series' ? selected.reduce((n, f) => n + size(f), 0) : size(first)) : 0
  function tile(f: Fan) {
    const picked = selected.indexOf(f)
    return (
      <div key={f.id} className={'node ' + (picked >= 0 ? 'marked' : '')}>
        <button
          className="unit"
          data-fan={number(f)}
          aria-pressed={picked >= 0}
          title={(model(s, f).cable ? 'Dây ' : 'Quạt ') + number(f) + ' · ' + model(s, f).name}
          onClick={(e) => choose(f, e.shiftKey || e.ctrlKey)}
        >
          <div className="avatar">
            <Face
              template={model(s, f)}
              led={led}
              small
              color={(d) => {
                const v = f.port < 0 ? 0 : image[f.port][channel(s, f, d.address)]
                return v ? hex(v) : '#292d41'
              }}
            />
          </div>
          <div>
            {model(s, f).cable ? 'Dây' : 'Quạt'} {number(f)}
            <small>
              {f.source
                ? f.mirrored
                  ? 'Mirror'
                  : 'Song song'
                : f.port < 0
                  ? size(f) + ' LED'
                  : f.start + 1 + ' – ' + (f.start + size(f))}
            </small>
          </div>
        </button>
        <button
          className="join"
          title={(picked >= 0 ? 'Bỏ chọn quạt ' : 'Chọn thêm quạt ') + number(f)}
          onClick={() => choose(f, true)}
        >
          {picked >= 0 ? picked + 1 : '+'}
        </button>
      </div>
    )
  }
  return (
    <>
      <section className="desk signal">
        <div className="bar">
          <Network />
          <h2>Hub ảo</h2>
          <span className="connection">{scanning ? 'Đang dò tín hiệu' : '5 cổng ARGB'}</span>
          <div className="spacer" />
          <div className="tools">
            <button
              title="Hoàn tác kết nối"
              disabled={!canBack}
              onClick={() => {
                stop()
                undo()
              }}
            >
              <Undo2 />
            </button>
            <button
              title="Làm lại kết nối"
              disabled={!canNext}
              onClick={() => {
                stop()
                redo()
              }}
            >
              <Redo2 />
            </button>
          </div>
        </div>
        <div className="wires gridpaper">
          {[...ports.keys(), -1].map((p) => {
            const list = used(p)
            if (p < 0 && !list.length) return null
            const n = list.reduce((a, f) => a + size(f), 0)
            return (
              <div className={'wire ' + (first?.port === p ? 'focus' : '')} key={p}>
                <div className="socket">
                  <b>{p === -1 ? 'Chưa gán' : 'Cổng ' + pad(p + 1)}</b>
                  {p >= 0 && (
                    <>
                      <small>
                        {n} / {ports[p]} LED
                      </small>
                      <div className="capacity">
                        <i style={{ width: (100 * n) / ports[p] + '%' }} />
                      </div>
                    </>
                  )}
                </div>
                <div className="branches">
                  {!list.length && <small>Chưa nối quạt</small>}
                  {list.map((f) => (
                    <div key={f.id} className="branch">
                      {p >= 0 && <ArrowRight />}
                      <div className="stack">
                        {tile(f)}
                        {fans.filter((a) => a.source === f.id).map(tile)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
        <div className="bus">
          {first && first.port >= 0 ? (
            <>
              <div className="line">
                <b>
                  Cổng {pad(first.port + 1)} → {model(s, first).cable ? 'Dây' : 'Quạt'} {number(first)}
                </b>
                <small>
                  {group ? 'Vùng' : 'LED'} {index + 1} / {entries.length} · {current?.name}
                </small>
              </div>
              <div className="channels">
                {image[first.port].map((c, i) => {
                  const local = i - first.start
                  const inRange = local >= 0 && local < size(first)
                  const on = current?.addresses.some((a) => channel(s, first, a) === i)
                  return (
                    <button
                      key={i}
                      disabled={!inRange}
                      title={'LED cổng ' + (i + 1)}
                      className={on ? 'needle' : ''}
                      style={{ background: c ? hex(c) : '#303549' }}
                      onClick={() => {
                        byZone(false)
                        play(false)
                        light(true)
                        step(first.mirrored ? size(first) - 1 - local : local)
                      }}
                    />
                  )
                })}
              </div>
            </>
          ) : (
            <span>Chọn quạt đã gán cổng để xem dải tín hiệu.</span>
          )}
        </div>
      </section>
      <div className="inspector">
        <div className="scroll">
          <div className="line">
            <h2>Kết nối</h2>
            <small>{selected.length} thiết bị</small>
          </div>
          <p className="hint">Chọn quạt đầu làm nguồn. Bấm + trên các quạt khác theo thứ tự muốn nối.</p>
          {!first ? (
            <p>Chọn một quạt trên sơ đồ tín hiệu.</p>
          ) : (
            <>
              <div className="picks">
                {selected.map((f) => (
                  <button key={f.id} onClick={() => choose(f, true)} title={'Bỏ chọn quạt ' + number(f)}>
                    Q{number(f)} ×
                  </button>
                ))}
              </div>
              <div className="switch pair routing">
                {(Object.keys(modes) as Wiring[]).map((k) => (
                  <button
                    key={k}
                    disabled={k !== 'series' && selected.length < 2}
                    onClick={() => setMode(k)}
                    className={mode === k ? 'chosen' : ''}
                  >
                    {modes[k]}
                  </button>
                ))}
              </div>
              <p className="hint">
                {mode === 'series'
                  ? 'Mỗi quạt dùng một dải riêng.'
                  : mode === 'mirror'
                    ? 'Các nhánh đọc ngược dải của quạt đầu.'
                    : 'Các nhánh lặp cùng màu và thứ tự.'}{' '}
                Cần {cost} địa chỉ.
              </p>
              <div className="line">
                <select aria-label="Cổng đích" value={port} onChange={(e) => setPort(+e.target.value)}>
                  {ports.map((n, i) => (
                    <option key={i} value={i}>
                      Cổng {pad(i + 1)} · {n}
                    </option>
                  ))}
                </select>
                <label>
                  LED{' '}
                  <input
                    type="number"
                    min={1}
                    max={ports[port]}
                    value={start}
                    aria-label="LED bắt đầu"
                    onChange={(e) => setStart(e.target.value)}
                  />
                </label>
              </div>
              <div className="line actions">
                <button className="prime" onClick={() => apply()}>
                  <Network />
                  Áp dụng
                </button>
                <button onClick={() => apply(true)} title="Bỏ gán cổng">
                  <Unplug />
                </button>
              </div>
              <hr />
              <h3>
                Dò {model(s, first).cable ? 'dây' : 'quạt'} {number(first)}
              </h3>
              <div className="switch pair">
                {['Từng LED', 'Theo vùng'].map((name, i) => (
                  <button
                    key={name}
                    className={group === !!i ? 'chosen' : ''}
                    onClick={() => {
                      byZone(!!i)
                      step(0)
                      light(true)
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <select
                className="wide"
                value={index}
                aria-label="Điểm cần dò"
                onChange={(e) => {
                  step(+e.target.value)
                  play(false)
                  light(true)
                }}
              >
                {entries.map((v, i) => (
                  <option key={i} value={i}>
                    {i + 1} · {v.name}
                  </option>
                ))}
              </select>
              <div className="line actions">
                <button
                  title="Dò trước"
                  onClick={() => {
                    step((index + entries.length - 1) % entries.length)
                    play(false)
                    light(true)
                  }}
                >
                  <ChevronLeft />
                </button>
                <button
                  className={scanning ? 'lit' : 'prime'}
                  disabled={first.port < 0}
                  onClick={() => {
                    probe(!live)
                    play(false)
                    light(true)
                  }}
                >
                  <Activity />
                  {scanning ? 'Dừng dò' : 'Nháy thử'}
                </button>
                <button
                  title="Dò tiếp"
                  onClick={() => {
                    step((index + 1) % entries.length)
                    play(false)
                    light(true)
                  }}
                >
                  <ChevronRight />
                </button>
              </div>
              <button
                className="wide"
                disabled={first.port < 0}
                onClick={() => {
                  probe(true)
                  light(true)
                  play(!auto)
                }}
              >
                {auto ? <Pause /> : <Play />}
                {auto ? 'Tạm dừng' : 'Quét tự động'}
              </button>
              <button className="wide" onClick={() => edit(first.model)}>
                <PenLine />
                Sửa mẫu {model(s, first).cable ? 'dây' : 'quạt'} {number(first)}
              </button>
            </>
          )}
        </div>
      </div>
    </>
  )
}
