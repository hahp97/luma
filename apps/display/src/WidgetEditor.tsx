import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronRight,
  Plus,
  X,
  Gauge,
  Clock3,
  Type,
  Cpu,
  MemoryStick,
  Thermometer,
  Trash2,
  ArrowUpToLine,
  Copy,
} from 'lucide-react'
import {
  maxFont,
  newWidget,
  position,
  widgetBox,
  widgetKinds,
  widgetLabel,
  widgetLimit,
  widgetValue,
  type LCDMetrics,
  type Widget,
} from './widgets'

type EditorProps = {
  widgets: Widget[]
  change: (items: Widget[]) => void
  w: number
  h: number
  en: boolean
  selected: number
  select: (index: number) => void
  snap: boolean
}
const icons = {
  text: Type,
  clock: Clock3,
  cpu: Cpu,
  gpu: MemoryStick,
  cpuTemp: Thermometer,
  gpuTemp: Thermometer,
  cpuMHz: Gauge,
  gpuMHz: Gauge,
}
const replace = (list: Widget[], i: number, edit: Partial<Widget>) =>
  list.map((item, j) => (j === i ? { ...item, ...edit } : item))

export function WidgetControls({
  widgets,
  change,
  w,
  h,
  en,
  selected,
  select,
  snap,
  setSnap,
  metrics,
  now,
}: EditorProps & {
  setSnap: (yes: boolean) => void
  metrics?: LCDMetrics
  now: Date
}) {
  const t = (vi: string, english: string) => (en ? english : vi)
  const item = widgets[selected]
  const full = widgets.length >= widgetLimit
  const update = (edit: Partial<Widget>) => change(replace(widgets, selected, edit))
  const append = (item: Widget) => {
    change([...widgets, item])
    select(widgets.length)
  }
  const others = widgets.filter((_, i) => i !== selected)
  const names = widgets.map((layer) =>
    layer.kind === 'text' ? layer.text.trim() || widgetLabel('text', en) : widgetLabel(layer.kind, en),
  )
  const [adding, setAdding] = useState(false)
  const picker = !item || (adding && !full)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = list.current
    if (!el) return
    const row = el.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!row) return
    const top = row.offsetTop
    if (top < el.scrollTop) el.scrollTop = top
    else if (top + row.offsetHeight > el.scrollTop + el.clientHeight)
      el.scrollTop = top + row.offsetHeight - el.clientHeight
  }, [selected, widgets.length, picker])
  const slider = (key: 'size' | 'x' | 'y', name: string) => (
    <label key={key}>
      {name}
      <input
        type="range"
        data-widget={key}
        min={key === 'size' ? 8 : 0}
        max={key === 'size' ? maxFont : 100}
        step={key === 'size' ? 1 : 0.1}
        value={item[key]}
        onChange={(e) => update({ [key]: e.target.valueAsNumber })}
      />
      <output>
        {item[key]}
        {key === 'size' ? ' px' : '%'}
      </output>
    </label>
  )
  return (
    <div
      className="lcd-widgets"
      onKeyDown={(event) => {
        if (event.key === 'Escape') setAdding(false)
      }}
    >
      <div className="layer-stack">
        <div className="layer-heading">
          <h3>
            {t('Các lớp', 'Layers')}{' '}
            <span>
              {widgets.length}/{widgetLimit}
            </span>
          </h3>
          {item && (
            <button
              className="layer-add"
              data-widget="add"
              aria-expanded={picker}
              disabled={full}
              onClick={() => setAdding(!adding)}
            >
              {picker ? <X /> : <Plus />}
              {picker ? t('Đóng', 'Close') : t('Thêm lớp', 'Add layer')}
            </button>
          )}
        </div>
        {picker && (
          <div className="layer-picker">
            <small>
              {t('Chọn nội dung để thêm vào màn hình.', 'Choose what to add to your display.')}
            </small>
            <div className="lcd-widget-grid">
              {widgetKinds.map((kind) => {
                const Icon = icons[kind]
                return (
                  <button
                    key={kind}
                    data-widget-add={kind}
                    disabled={full}
                    onClick={() => {
                      append(newWidget(kind, widgets.length, w, h))
                      setAdding(false)
                    }}
                  >
                    <Icon />
                    {widgetLabel(kind, en)}
                  </button>
                )
              })}
            </div>
          </div>
        )}
        {item && (
          <div ref={list} className="layer-list" role="group" aria-label={t('Chọn lớp', 'Select layer')}>
            {widgets
              .map((layer, i) => {
                const Icon = icons[layer.kind]
                const name = names[i]
                const duplicate = names.indexOf(name) !== names.lastIndexOf(name)
                return (
                  <button
                    key={i}
                    data-widget-layer={i}
                    aria-pressed={selected === i}
                    title={name}
                    onClick={() => {
                      select(i)
                      setAdding(false)
                    }}
                  >
                    <Icon />
                    <span>{name}</span>
                    {duplicate && <small>#{i + 1}</small>}
                    {selected === i && <Check />}
                  </button>
                )
              })
              .reverse()}
          </div>
        )}
      </div>
      {item && (
        <>
          <div className="layer-edit">
            <div className="layer-heading">
              <h3>{t('Chỉnh lớp', 'Edit layer')}</h3>
              <div className="layer-actions">
                <button
                  data-widget="front"
                  title={t('Đưa lên trên cùng', 'Bring to front')}
                  disabled={selected === widgets.length - 1}
                  onClick={() => {
                    change([...others, item])
                    select(others.length)
                  }}
                >
                  <ArrowUpToLine />
                </button>
                <button
                  data-widget="duplicate"
                  title={t('Nhân đôi', 'Duplicate')}
                  disabled={full}
                  onClick={() => {
                    append({ ...item, y: item.y > 80 ? item.y - 15 : item.y + 15 })
                    setAdding(false)
                  }}
                >
                  <Copy />
                </button>
                <button
                  data-widget="delete"
                  title={t('Xóa lớp', 'Delete layer')}
                  onClick={() => {
                    change(others)
                    select(Math.max(0, selected - 1))
                    setAdding(false)
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
            {item.kind === 'text' ? (
              <label className="layer-content">
                {t('Nội dung', 'Text')}
                <input
                  type="text"
                  data-widget="text"
                  maxLength={48}
                  value={item.text}
                  placeholder={t('Văn bản', 'Text')}
                  onChange={(e) => update({ text: e.target.value })}
                />
              </label>
            ) : (
              <div className="layer-value">
                {t('Giá trị', 'Value')}
                <output className="lcd-widget-reading">{widgetValue(item, now, metrics)}</output>
              </div>
            )}
            <div className="lcd-crop">{slider('size', t('Cỡ chữ', 'Size'))}</div>
            <div className="layer-format">
              <label className="layer-color">
                {t('Màu chữ', 'Color')}
                <input
                  type="color"
                  data-widget="color"
                  value={item.color}
                  onChange={(e) => update({ color: e.target.value })}
                />
              </label>
              <label className="lcd-widget-toggle">
                <input
                  data-widget="panel"
                  type="checkbox"
                  checked={item.panel}
                  onChange={(e) => update({ panel: e.target.checked })}
                />
                {t('Nền tối', 'Backdrop')}
              </label>
            </div>
          </div>
          <div className="layer-placement">
            <details>
              <summary>
                <ChevronRight />
                {t('Vị trí', 'Position')}
              </summary>
              <div className="lcd-crop">
                {slider('x', t('Ngang', 'Across'))}
                {slider('y', t('Dọc', 'Down'))}
              </div>
              <label className="lcd-widget-toggle">
                <input
                  data-widget="snap"
                  type="checkbox"
                  checked={snap}
                  onChange={(e) => setSnap(e.target.checked)}
                />
                {t('Căn theo lưới 5% khi kéo', 'Snap to 5% grid while dragging')}
              </label>
            </details>
            <small>
              {t(
                'Kéo lớp trên màn hình hoặc dùng phím mũi tên.',
                'Drag the layer on the display or use the arrow keys.',
              )}
            </small>
          </div>
        </>
      )}
    </div>
  )
}

type Drag = {
  pointer: number
  index: number
  left: number
  top: number
  originX: number
  originY: number
}
export function WidgetTargets({
  widgets,
  change,
  w,
  h,
  en,
  selected,
  select,
  snap,
  dragging,
  setDragging,
}: EditorProps & { dragging: boolean; setDragging: (state: boolean) => void }) {
  const drag = useRef<Drag | null>(null)
  const [measure] = useState(() => document.createElement('canvas').getContext('2d')!)
  useEffect(() => {
    if (!dragging) return
    // A profile change in a linked window can remove a captured button mid-drag.
    const stop = (e: PointerEvent) => {
      if (e.pointerId === drag.current?.pointer) {
        drag.current = null
        setDragging(false)
      }
    }
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
    return () => {
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
    }
  }, [dragging, setDragging])
  if (!widgets.length) return null
  return (
    <div className="lcd-widget-targets" data-grid={dragging && snap}>
      {widgets.map((item, i) => {
        const { x, y, width, height } = widgetBox(item, w, h, (font, label) => {
          measure.font = font
          return measure.measureText(label).width
        })
        return (
          <button
            key={i}
            data-widget-index={i}
            data-active={i === selected}
            aria-label={widgetLabel(item.kind, en) + ' ' + (i + 1)}
            style={{
              left: (x / w) * 100 + '%',
              top: (y / h) * 100 + '%',
              width: (width / w) * 100 + '%',
              height: (height / h) * 100 + '%',
            }}
            onFocus={() => select(i)}
            onPointerDown={(e) => {
              if (e.button !== 0 || drag.current) return
              select(i)
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = {
                pointer: e.pointerId,
                index: i,
                left: e.clientX,
                top: e.clientY,
                originX: (x / w) * 100,
                originY: (y / h) * 100,
              }
              setDragging(true)
            }}
            onPointerMove={(e) => {
              const start = drag.current
              if (!start || start.pointer !== e.pointerId || start.index !== i) return
              const rect = e.currentTarget.parentElement!.getBoundingClientRect()
              const grid = snap && !e.altKey
              change(
                replace(widgets, i, {
                  x: position(start.originX + ((e.clientX - start.left) * 100) / rect.width, grid),
                  y: position(start.originY + ((e.clientY - start.top) * 100) / rect.height, grid),
                }),
              )
            }}
            onLostPointerCapture={(e) => {
              if (drag.current?.pointer === e.pointerId) {
                drag.current = null
                setDragging(false)
              }
            }}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 5 : 1
              const axis =
                e.key === 'ArrowUp' || e.key === 'ArrowDown'
                  ? 'y'
                  : e.key === 'ArrowLeft' || e.key === 'ArrowRight'
                    ? 'x'
                    : null
              if (!axis) return
              e.preventDefault()
              const amount = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -step : step
              const center = axis === 'x' ? x / w : y / h
              change(replace(widgets, i, { [axis]: position(center * 100 + amount, false) }))
            }}
          />
        )
      })}
    </div>
  )
}
