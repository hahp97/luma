/** @jsxImportSource ../locale */
import { useState, useRef, useEffect, useLayoutEffect } from 'react'
import {
  Plus,
  Minus,
  Copy,
  Trash2,
  RotateCw,
  FlipHorizontal,
  Grid2X2,
  MousePointer2,
  Hand,
  Maximize,
  Play,
  Pause,
  Group,
  Ungroup,
  Paintbrush,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  ChevronsLeftRight,
  ChevronsUpDown,
  PenLine,
  Undo2,
  Redo2,
  ArrowRight,
  ArrowDown,
  ArrowUp,
  ArrowLeft,
} from 'lucide-react'
import { defaultRate } from '../../../../packages/device-sdk/src/manager'
import { Face } from './Face'
import {
  bounds,
  model,
  count,
  append,
  allocate,
  copies,
  free,
  ports,
  clamp,
  uid,
  sample,
  project,
  channel,
  sourceDot,
  primary,
  syncBranches,
  type Dot,
  type Fan,
  type Scene,
  type Point,
} from './model'
import { hex, send } from '../../../../packages/ui/src'
import type { Snapshot } from '../../../../packages/device-sdk/src'
type Props = {
  scene: Scene
  commit: (s: Scene) => void
  led: boolean
  ids: string[]
  pick: (ids: string[]) => void
  add: () => void
  edit: (id: string) => void
  device: Snapshot
  undo: () => void
  redo: () => void
  canBack: boolean
  canNext: boolean
  notify: (msg: string) => void
}
type Drag = {
  mode: 'move' | 'pan' | 'box' | 'size'
  origin: Point
  ids: string[]
  start: Point
  all: Fan[]
  extend: boolean
}
const pad = (i: number) => String(i).padStart(2, '0')
const labels: Record<string, string> = { top: 'Cụm trên', bottom: 'Cụm dưới', side: 'Cụm hông' }
function Num({
  v,
  action,
  min = -5000,
  max = 5000,
  title,
}: {
  v: number
  action: (v: number) => void
  min?: number
  max?: number
  title: string
}) {
  const [draft, set] = useState<string | null>(null)
  return (
    <input
      aria-label={title}
      type="number"
      value={draft ?? Math.round(v)}
      min={min}
      max={max}
      onChange={(e) => set(e.target.value)}
      onBlur={() => {
        if (draft) action(clamp(Math.round(+draft), min, max))
        set(null)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') set(null)
      }}
    />
  )
}
export function Field({
  scene,
  commit,
  led,
  ids,
  pick,
  add,
  edit,
  device,
  undo,
  redo,
  canBack,
  canNext,
  notify,
}: Props) {
  const [temp, setTemp] = useState<Fan[] | null>(null),
    [gap, setGap] = useState(8)
  const [space, hold] = useState(false),
    [tool, changeTool] = useState<'select' | 'pan' | 'paint'>('select')
  const [snap, toggle] = useState(true),
    [paint, tint] = useState('#48ffdf')
  const [playing, play] = useState(false),
    [phase, setPhase] = useState(0)
  const [size, resize] = useState({ w: 900, h: 680 }),
    [pan, movePan] = useState({ x: 480, y: 360 }),
    [zoom, setZoom] = useState(1)
  const [rect, box] = useState<null | { x: number; y: number; w: number; h: number }>(null)
  const canvas = useRef<HTMLDivElement>(null),
    drag = useRef<Drag | null>(null),
    clip = useRef<Fan[]>([])
  const fans = temp ?? scene.fans
  const chosen = fans.filter((f) => ids.includes(f.id)),
    first = chosen[0],
    b = chosen.length ? bounds(chosen) : null
  const group = first?.group && chosen.every((f) => f.group === first.group) ? first.group : ''
  const scale = Math.min(size.w / 980, size.h / 760) * zoom
  const [guides, guide] = useState<{ x?: number; y?: number }>({})
  const ox = size.w / 2 - pan.x * scale,
    oy = size.h / 2 - pan.y * scale
  const hand = tool === 'pan' || space
  const screen = (p: Point) => ({ left: ox + p.x * scale, top: oy + p.y * scale })
  const local = (x: number, y: number) => ({ x: (x - ox) / scale, y: (y - oy) / scale })
  const point = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const rate = device.sourceRate ?? device.manager?.rate ?? defaultRate
  const shouldSimulate = playing && scene.effect !== 'rgb'
  const latest = useRef({ scene, phase })
  latest.current = { scene, phase }
  useEffect(() => {
    if (!shouldSimulate) return
    let ended = false,
      timer = 0,
      last = performance.now(),
      due = last
    async function step() {
      const data = latest.current,
        now = performance.now()
      data.phase = (data.phase + ((now - last) * data.scene.speed) / 4200) % 2
      last = now
      setPhase(data.phase)
      try {
        await send({ op: 'preview', value: project(data.scene, data.phase) })
      } catch {
        if (!ended) {
          notify('Không gửi được khung mô phỏng')
          play(false)
        }
      }
      due = Math.max(due + 1000 / rate, performance.now() + 1)
      if (!ended) timer = window.setTimeout(step, Math.ceil(due - performance.now()))
    }
    void step()
    return () => {
      ended = true
      window.clearTimeout(timer)
      void send({ op: 'preview', value: null })
    }
  }, [shouldSimulate, rate])
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([r]) => resize({ w: r.contentRect.width, h: r.contentRect.height }))
    ro.observe(canvas.current!)
    return () => ro.disconnect()
  }, [])
  function fit(items = fans) {
    if (!items.length) {
      setZoom(1)
      movePan({ x: 480, y: 360 })
      return
    }
    const a = bounds(items)
    movePan({ x: a.x + a.w / 2, y: a.y + a.h / 2 })
    setZoom(clamp(Math.min((size.w - 55) / a.w, (size.h - 137) / a.h) / (scale / zoom), 0.12, 4))
  }
  function magnify(z: number, x = size.w / 2, y = size.h / 2) {
    const after = clamp(z, 0.12, 5),
      p = local(x, y)
    setZoom(after)
    movePan({ x: p.x - ((p.x - pan.x) * zoom) / after, y: p.y - ((p.y - pan.y) * zoom) / after })
  }
  const preview =
    fans.some((f) => f.source) && scene.effect !== 'rgb' ? project({ ...scene, fans }, phase) : null
  function modify(fn: (f: Fan) => Fan) {
    commit(syncBranches({ ...scene, fans: scene.fans.map((f) => (ids.includes(f.id) ? fn(f) : f)) }))
  }
  function duplicate(items = chosen) {
    if (!items.length) return
    const list = copies(
      items.filter((f) => scene.templates.some((t) => t.id === f.model)),
      32,
      32,
    )
    if (!list.length) {
      notify('Mẫu trong bộ nhớ tạm không còn trong thư viện')
      return
    }
    const out = append(scene, list)
    commit(out)
    pick(list.map((f) => f.id))
    notify(
      out.fans.slice(-list.length).some((f) => f.port < 0)
        ? 'Đã nhân bản · Có thiết bị chưa gán cổng'
        : 'Đã nhân bản và cấp địa chỉ riêng',
    )
  }
  function groupSelection(split = false) {
    if (!chosen.length) return
    const key = split ? '' : uid()
    modify((f) => ({ ...f, group: key }))
  }
  function remove() {
    if (chosen.length) {
      commit(syncBranches({ ...scene, fans: scene.fans.filter((f) => !ids.includes(f.id)) }))
      pick([])
    }
  }
  function turn() {
    modify((f) => ({ ...f, angle: (f.angle + 90) % 360 }))
  }
  function flip() {
    modify((f) => ({ ...f, flip: !f.flip }))
  }
  function align(i: number) {
    if (!b) return
    modify((f) =>
      i < 3
        ? { ...f, x: b.x + ((b.w - f.size) * i) / 2 }
        : { ...f, y: b.y + ((b.h - f.size) * (i - 3)) / 2 },
    )
  }
  function distribute(axis: 'x' | 'y', spacing = gap) {
    const other = axis === 'x' ? 'y' : 'x'
    const list = [...chosen].sort((a, b) => a[axis] - b[axis] || a[other] - b[other])
    const first = list[0]
    let pos = first[axis]
    const positions = new Map<string, number>()
    for (const f of list) {
      positions.set(f.id, pos)
      pos += f.size + spacing
    }
    modify((f) => ({ ...f, [axis]: positions.get(f.id)!, [other]: first[other] }))
  }
  function begin(e: React.PointerEvent, f?: Fan, resize = false) {
    if (e.button === 2) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const origin = point(e),
      extend = e.ctrlKey || e.shiftKey
    let sel = ids.filter((id) => fans.some((f) => f.id === id))
    const mode = hand || e.button === 1 ? 'pan' : resize ? 'size' : f ? 'move' : 'box'
    if (f && mode === 'move') {
      const linked =
        f.group && !e.altKey ? fans.filter((a) => a.group === f.group).map((a) => a.id) : [f.id]
      if (extend)
        sel = ids.includes(f.id)
          ? ids.filter((id) => !linked.includes(id))
          : [...new Set([...ids, ...linked])]
      else if (!ids.includes(f.id) || e.altKey) sel = linked
      pick(sel)
    }
    if (mode === 'box' && !extend) {
      pick([])
      sel = []
    }
    drag.current = { mode, origin, ids: sel, start: pan, all: fans, extend }
  }
  function motion(e: React.PointerEvent) {
    const g = drag.current
    if (!g) return
    const p = point(e),
      dx = (p.x - g.origin.x) / scale,
      dy = (p.y - g.origin.y) / scale
    if (g.mode === 'pan') {
      movePan({ x: g.start.x - dx, y: g.start.y - dy })
      return
    }
    if (g.mode === 'box') {
      box({
        x: Math.min(g.origin.x, p.x),
        y: Math.min(g.origin.y, p.y),
        w: Math.abs(p.x - g.origin.x),
        h: Math.abs(p.y - g.origin.y),
      })
      return
    }
    const items = g.all.filter((f) => g.ids.includes(f.id))
    if (!items.length) return
    const a = bounds(items)
    const step = (n: number) => (snap && !e.altKey ? Math.round(n / 8) * 8 : Math.round(n))
    function align(pos: number, extent: number, delta: number, axis: 'x' | 'y') {
      let result = step(delta),
        distance = 5 / scale,
        line: number | undefined
      if (snap && !e.altKey && g?.mode === 'move')
        for (const f of g.all) {
          if (g.ids.includes(f.id)) continue
          for (const target of [f[axis], f[axis] + f.size / 2, f[axis] + f.size]) {
            for (const edge of [pos, pos + extent / 2, pos + extent]) {
              const gap = Math.abs(target - edge - delta)
              if (gap < distance) {
                distance = gap
                result = target - edge
                line = target
              }
            }
          }
        }
      return { result, line }
    }
    const horizontal = align(a.x, a.w, dx, 'x'),
      vertical = align(a.y, a.h, dy, 'y')
    guide({ x: horizontal.line, y: vertical.line })
    const k = clamp(
      1 + Math.max(dx / a.w, dy / a.h),
      Math.max(...items.map((f) => 48 / f.size)),
      Math.min(...items.map((f) => 480 / f.size)),
    )
    setTemp(
      g.all.map((f) =>
        !g.ids.includes(f.id)
          ? f
          : g.mode === 'move'
            ? { ...f, x: f.x + horizontal.result, y: f.y + vertical.result }
            : {
                ...f,
                x: a.x + (f.x - a.x) * k,
                y: a.y + (f.y - a.y) * k,
                size: f.size * k,
              },
      ),
    )
  }
  function end() {
    const g = drag.current
    if (g && rect) {
      const inside = fans.filter((f) => {
        const p = screen(f)
        return (
          p.left <= rect.x + rect.w &&
          p.top <= rect.y + rect.h &&
          p.left + f.size * scale >= rect.x &&
          p.top + f.size * scale >= rect.y
        )
      })
      pick([...new Set([...g.ids, ...inside.map((f) => f.id)])])
    }
    if (g && temp) commit({ ...scene, fans: temp })
    guide({})
    drag.current = null
    box(null)
    setTemp(null)
  }
  function assign(port: number, start?: number) {
    const f = { ...first, source: undefined, mirrored: undefined }
    const change =
      port < 0
        ? { ...f, port: -1, start: 0 }
        : start === undefined
          ? allocate(scene, f, port)
          : { ...f, port, start }
    if (port !== change.port || (port >= 0 && !free(scene, f, port, change.start))) {
      notify('Dải này đã dùng hoặc vượt giới hạn cổng')
      return
    }
    modify(() => change)
  }
  function brush(f: Fan, d: Dot) {
    const { owner, dot } = sourceDot(scene, f, d)
    pick([owner.id])
    commit({
      ...scene,
      fans: scene.fans.map((a) =>
        a.id === owner.id ? { ...a, ink: { ...a.ink, [dot.key]: paint } } : a,
      ),
    })
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.target instanceof Element && e.target.matches('input,select,textarea')) return
      const k = e.key.toLowerCase(),
        ctrl = e.ctrlKey || e.metaKey
      if (ctrl && k === 'd') duplicate()
      else if (ctrl && k === 'a') pick(fans.map((f) => f.id))
      else if (ctrl && k === 'c') clip.current = chosen
      else if (ctrl && k === 'v') duplicate(clip.current)
      else if (ctrl && k === 'g') groupSelection(e.shiftKey)
      else if (ctrl && k === 'z') e.shiftKey ? redo() : undo()
      else if (ctrl && k === 'y') redo()
      else if (ctrl) return
      else if (e.code === 'Space') hold(true)
      else if (k === 'delete' || k === 'backspace') remove()
      else if (k === 'r') turn()
      else if (k === 'f') flip()
      else if (k === 'b') changeTool('paint')
      else if (k === 'v' || k === 'escape') {
        changeTool('select')
        pick([])
      } else if (k.startsWith('arrow')) {
        const a = e.shiftKey ? 10 : 1
        modify((f) => ({
          ...f,
          x: f.x + (k === 'arrowleft' ? -a : k === 'arrowright' ? a : 0),
          y: f.y + (k === 'arrowup' ? -a : k === 'arrowdown' ? a : 0),
        }))
      } else return
      e.preventDefault()
    }
    function up(e: KeyboardEvent) {
      if (e.code === 'Space') hold(false)
    }
    function blur() {
      hold(false)
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  })
  const aligns = [
    AlignStartVertical,
    AlignCenterVertical,
    AlignEndVertical,
    AlignStartHorizontal,
    AlignCenterHorizontal,
    AlignEndHorizontal,
  ]
  const name =
    (chosen.length > 1 && group && labels[group]) ||
    (chosen.length === 1
      ? (model(scene, first).cable ? 'Dây nguồn ' : 'Quạt ') + pad(fans.indexOf(first) + 1)
      : chosen.length
        ? 'Nhóm thiết bị'
        : 'Toàn cảnh')
  const rulerStep = scale < 0.4 ? 500 : scale > 1.2 ? 100 : 200
  function ruler(vertical = false) {
    const origin = vertical ? oy : ox
    const start = Math.ceil(-origin / scale / rulerStep)
    return Array.from(
      { length: Math.ceil((vertical ? size.h : size.w) / (scale * rulerStep)) + 1 },
      (_, i) => {
        const v = (start + i) * rulerStep
        return (
          <span key={v} style={vertical ? { top: origin + v * scale } : { left: origin + v * scale }}>
            {v}
          </span>
        )
      },
    )
  }
  return (
    <>
      <section className="desk field">
        <div className="bar">
          <button className="prime" onClick={add}>
            <Plus />
            Thêm quạt
          </button>
          <div className="tools">
            {aligns.map((Icon, i) => (
              <button
                key={i}
                disabled={chosen.length < 2}
                title={['Căn trái', 'Giữa ngang', 'Căn phải', 'Căn trên', 'Giữa dọc', 'Căn dưới'][i]}
                onClick={() => align(i)}
              >
                <Icon />
              </button>
            ))}
          </div>
          <button
            title="Bám lưới 8 đơn vị"
            aria-pressed={snap}
            className={snap ? 'lit' : ''}
            onClick={() => toggle(!snap)}
          >
            <Grid2X2 />
            <span>Bám lưới</span>
          </button>
          <button
            title="Gửi hiệu ứng đến hub ảo"
            disabled={scene.effect === 'rgb'}
            className={playing ? 'lit' : ''}
            onClick={() => play(!playing)}
          >
            {playing ? <Pause /> : <Play />}
            {playing ? 'Tạm dừng' : 'Xem thử'}
          </button>
        </div>
        <div className="workspace">
          <div className="rule along">{ruler()}</div>
          <div className="rule down">{ruler(true)}</div>
          <div
            className={'map ' + (hand ? 'pan' : '')}
            ref={canvas}
            style={{
              backgroundSize: 24 * scale + 'px ' + 24 * scale + 'px',
              backgroundPosition: ox + 'px ' + oy + 'px',
            }}
            onPointerDown={(e) => begin(e)}
            onPointerMove={motion}
            onPointerUp={end}
            onPointerCancel={() => {
              guide({})
              drag.current = null
              setTemp(null)
              box(null)
            }}
            onWheel={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              magnify(zoom * Math.exp(-e.deltaY * 0.001), e.clientX - r.left, e.clientY - r.top)
            }}
          >
            {guides.x !== undefined && (
              <i
                className="snap-line"
                style={{ left: ox + scale * guides.x, top: 0, width: 1, height: '100%' }}
              />
            )}
            {guides.y !== undefined && (
              <i
                className="snap-line"
                style={{ top: oy + scale * guides.y, left: 0, height: 1, width: '100%' }}
              />
            )}
            {fans.map((f) => (
              <div
                key={f.id}
                className={'instance ' + (ids.includes(f.id) ? 'picked' : '')}
                data-id={f.id}
                style={{
                  ...screen(f),
                  height: f.size * scale,
                  width: f.size * scale,
                  transform: 'rotate(' + f.angle + 'deg) scaleX(' + (f.flip ? -1 : 1) + ')',
                }}
                onPointerDown={(e) => begin(e, f)}
                onDoubleClick={() => pick([f.id])}
              >
                <Face
                  template={model(scene, f)}
                  led={led}
                  small={scale < 1.3}
                  onDot={tool === 'paint' && !hand ? (d) => brush(f, d) : undefined}
                  color={(d) => {
                    if (device.studio?.active && !shouldSimulate)
                      return f.port < 0
                        ? '#404558'
                        : hex(device.frame[f.port][channel(scene, f, d.address)])
                    if (scene.effect === 'rgb') {
                      const { owner, dot } = sourceDot(scene, f, d)
                      return (
                        owner.ink[dot.key] ??
                        (f.port < 0
                          ? '#404558'
                          : hex(device.frame[f.port][channel(scene, f, d.address)]))
                      )
                    }
                    return f.source && preview
                      ? hex(preview[f.port][channel(scene, f, d.address)])
                      : sample(scene, f, d, phase)
                  }}
                />
                {f.port === -1 && <em title="Chưa gán cổng">!</em>}
              </div>
            ))}
            {!fans.length && <div className="empty">Chọn “Thêm quạt” để bắt đầu.</div>}
            {b && (
              <div
                className="selection"
                style={{ ...screen(b), width: b.w * scale, height: b.h * scale }}
              >
                <b>{name}</b>
                <i />
                <i />
                <i />
                <i className="resize" onPointerDown={(e) => begin(e, undefined, true)} />
              </div>
            )}
            {rect && (
              <div
                className="marquee"
                style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
              />
            )}
          </div>
          <div className="floatbar">
            <button
              className={!hand && tool === 'select' ? 'chosen' : ''}
              title="Chọn · V"
              onClick={() => changeTool('select')}
            >
              <MousePointer2 />
            </button>
            <button
              title="Di chuyển · Space"
              className={hand ? 'chosen' : ''}
              onClick={() => changeTool('pan')}
            >
              <Hand />
            </button>
            <button
              title="Tô LED · B"
              className={!hand && tool === 'paint' ? 'chosen' : ''}
              onClick={() => changeTool('paint')}
            >
              <Paintbrush />
            </button>
            {tool === 'paint' && (
              <input
                type="color"
                aria-label="Màu cọ"
                value={paint}
                onChange={(e) => tint(e.target.value)}
              />
            )}
            <i />
            <button title="Thu nhỏ" onClick={() => magnify(zoom / 1.2)}>
              <Minus />
            </button>
            <button onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
            <button title="Phóng to" onClick={() => magnify(zoom * 1.2)}>
              <Plus />
            </button>
            <button title="Vừa khung" onClick={() => fit()}>
              <Maximize />
            </button>
          </div>
        </div>
      </section>
      <div className="inspector">
        <div className="scroll">
          <div className="line">
            <h2>{name}</h2>
            <div className="tools">
              <button title="Hoàn tác · Ctrl Z" disabled={!canBack} onClick={undo}>
                <Undo2 />
              </button>
              <button title="Làm lại · Ctrl Y" disabled={!canNext} onClick={redo}>
                <Redo2 />
              </button>
            </div>
          </div>
          {b && first ? (
            <>
              <div className="line subline">
                <span>{chosen.length} thiết bị đã chọn</span>
                <button onClick={() => duplicate()}>
                  <Copy />
                  Nhân bản
                </button>
              </div>
              <hr />
              <h3>Bố trí</h3>
              <div className="line xy">
                <label>
                  X<Num title="X" v={b.x} action={(x) => modify((f) => ({ ...f, x: f.x + x - b.x }))} />
                </label>
                <label>
                  Y<Num title="Y" v={b.y} action={(y) => modify((f) => ({ ...f, y: f.y + y - b.y }))} />
                </label>
              </div>
              <div className="line config">
                Xoay
                <div className="tools">
                  <button onClick={turn} title="Xoay 90° · R">
                    <RotateCw />
                    {first.angle}°
                  </button>
                  <button title="Lật · F" onClick={flip} className={first.flip ? 'lit' : ''}>
                    <FlipHorizontal />
                  </button>
                </div>
              </div>
              {chosen.length > 1 ? (
                <div className="line config">
                  <label>
                    Khoảng cách{' '}
                    <Num
                      title="Khoảng cách"
                      min={0}
                      max={500}
                      v={gap}
                      action={(v) => {
                        setGap(v)
                        distribute(b.w >= b.h ? 'x' : 'y', v)
                      }}
                    />
                  </label>
                  <div className="tools">
                    <button title="Xếp ngang" onClick={() => distribute('x')}>
                      <ChevronsLeftRight />
                    </button>
                    <button title="Xếp dọc" onClick={() => distribute('y')}>
                      <ChevronsUpDown />
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="line config">
                    <select
                      aria-label="Cổng ảo"
                      value={first.port}
                      onChange={(e) => assign(+e.target.value)}
                    >
                      <option value={-1}>Chưa gán</option>
                      {ports.map((n, i) => (
                        <option key={i} value={i}>
                          Cổng {pad(i + 1)} · {n}
                        </option>
                      ))}
                    </select>
                    {first.port >= 0 && (
                      <label>
                        LED
                        <Num
                          title="Địa chỉ đầu"
                          v={first.start + 1}
                          min={1}
                          max={ports[first.port]}
                          action={(v) => assign(first.port, v - 1)}
                        />
                      </label>
                    )}
                  </div>
                  {first.source && (
                    <p>
                      {first.mirrored ? 'Mirror' : 'Song song'} · Theo quạt{' '}
                      {pad(scene.fans.indexOf(primary(scene, first)) + 1)}. Đổi cổng để tách nhánh.
                    </p>
                  )}
                  <button className="wide" onClick={() => edit(first.model)}>
                    <PenLine />
                    Sửa mẫu · {count(model(scene, first))} LED
                  </button>
                </>
              )}
              {chosen.some((f) => Object.keys(f.ink).length > 0) && (
                <button className="wide" onClick={() => modify((f) => ({ ...f, ink: {} }))}>
                  Xóa màu tô tay
                </button>
              )}
            </>
          ) : (
            <p>Kéo để chọn vùng. Giữ Shift để chọn thêm, nhấp đúp để chỉnh riêng một quạt.</p>
          )}
          <hr />
          {device.studio?.active && (
            <>
              <p className="hint">
                {shouldSimulate ? 'Đang xem thử trên Field' : 'Đang hiển thị Studio'} ·{' '}
                {device.studio.config.name}
              </p>
              <button
                className="wide lit"
                onClick={() => void send({ op: 'transport', action: 'stop' })}
              >
                Dừng Studio
              </button>
              <hr />
            </>
          )}
          <h3>Hiệu ứng toàn cảnh</h3>
          <select
            className="wide"
            aria-label="Hiệu ứng"
            value={scene.effect}
            onChange={(e) => {
              if (e.target.value === 'rgb') play(false)
              commit({ ...scene, effect: e.target.value as Scene['effect'] })
            }}
          >
            <option value="wave">Sóng màu</option>
            <option value="radial">Lan tỏa</option>
            <option value="solid">Màu tĩnh</option>
            <option value="rgb">Theo cổng RGB ảo</option>
          </select>
          {scene.effect !== 'rgb' ? (
            <>
              <div
                className="spectrum"
                style={{
                  background:
                    scene.effect === 'solid'
                      ? scene.stops[0]
                      : 'linear-gradient(to right,' + scene.stops.join(',') + ')',
                }}
              >
                {scene.stops.slice(0, scene.effect === 'solid' ? 1 : 4).map((color, i) => (
                  <input
                    type="color"
                    aria-label={'Màu ' + (i + 1)}
                    key={i}
                    value={color}
                    onChange={(e) =>
                      commit({
                        ...scene,
                        stops: scene.stops.map((c, j) => (i === j ? e.target.value : c)),
                      })
                    }
                  />
                ))}
              </div>
              {scene.effect === 'wave' && (
                <div className="line config">
                  Hướng
                  <div className="tools">
                    {[ArrowRight, ArrowDown, ArrowLeft, ArrowUp].map((Icon, i) => (
                      <button
                        title={['Phải', 'Xuống', 'Trái', 'Lên'][i]}
                        key={i}
                        className={scene.dir === i * 90 ? 'chosen' : ''}
                        onClick={() => commit({ ...scene, dir: i * 90 })}
                      >
                        <Icon />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {scene.effect !== 'solid' && (
                <label className="line config">
                  Tốc độ{' '}
                  <input
                    type="range"
                    min=".1"
                    step=".1"
                    max="3"
                    value={scene.speed}
                    onChange={(e) => commit({ ...scene, speed: +e.target.value })}
                  />
                  {scene.speed.toFixed(1)}×
                </label>
              )}
            </>
          ) : (
            <button className="wide" onClick={() => window.luma.open('rgb')}>
              Chỉnh màu theo cổng
            </button>
          )}
        </div>
        {chosen.length > 0 && (
          <div className="bottom line">
            {chosen.length > 1 ? (
              <button onClick={() => groupSelection(!!group)}>
                {group ? <Ungroup /> : <Group />}
                {group ? 'Tách nhóm' : 'Gom nhóm'}
              </button>
            ) : (
              <button onClick={() => fit(chosen)}>
                <Maximize />
                Phóng vào
              </button>
            )}
            <button title="Xóa khỏi sơ đồ" onClick={remove}>
              <Trash2 />
              Xóa
            </button>
          </div>
        )}
      </div>
    </>
  )
}
