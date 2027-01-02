import type { Snapshot } from '../../../packages/device-sdk/src'

export const widgetKinds = [
  'text',
  'clock',
  'cpu',
  'gpu',
  'cpuTemp',
  'gpuTemp',
  'cpuMHz',
  'gpuMHz',
] as const
export type WidgetKind = (typeof widgetKinds)[number]
export type LCDMetrics = NonNullable<Snapshot['metrics']>
export type Widget = {
  kind: WidgetKind
  x: number
  y: number
  size: number
  text: string
  color: string
  panel: boolean
}
export const widgetLimit = 12
export const maxFont = 320
export function parseWidgets(raw: unknown): Widget[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw) || raw.length > widgetLimit) throw Error('Invalid LCD layers')
  return raw.map((item) => {
    const { kind, x, y, size, text, color, panel } = item ?? {}
    if (
      !widgetKinds.includes(kind) ||
      ![x, y].every((n) => Number.isFinite(n) && n >= 0 && n <= 100) ||
      !Number.isInteger(size) ||
      size < 8 ||
      size > maxFont ||
      typeof text !== 'string' ||
      text.length > 48 ||
      typeof color !== 'string' ||
      !/^#[a-f0-9]{6}$/i.test(color) ||
      typeof panel !== 'boolean'
    )
      throw Error('Invalid LCD widget')
    return { kind, x, y, size, text, color, panel }
  })
}
export function widgetLabel(kind: WidgetKind, en: boolean) {
  return {
    text: en ? 'Text' : 'Văn bản',
    clock: en ? 'Clock' : 'Đồng hồ',
    cpu: en ? 'CPU load' : 'Tải CPU',
    gpu: en ? 'GPU load' : 'Tải GPU',
    cpuTemp: en ? 'CPU temp' : 'Nhiệt CPU',
    cpuMHz: en ? 'CPU clock' : 'Xung CPU',
    gpuMHz: en ? 'GPU clock' : 'Xung GPU',
    gpuTemp: en ? 'GPU temp' : 'Nhiệt GPU',
  }[kind]
}
export function widgetValue({ kind, text }: Widget, now: Date, metrics?: LCDMetrics) {
  if (kind === 'text') return text
  if (kind === 'clock')
    return [now.getHours(), now.getMinutes(), now.getSeconds()]
      .map((n) => String(n).padStart(2, '0'))
      .join(':')
  const value = metrics?.[kind]
  const reading = value != null && Number.isFinite(value) ? Math.round(value) : '—'
  return (
    kind.slice(0, 3).toUpperCase() +
    '  ' +
    reading +
    (kind.endsWith('Temp') ? '°C' : kind.endsWith('MHz') ? ' MHz' : '%')
  )
}
export function position(value: number, snap: boolean) {
  const rounded = snap ? Math.round(value / 5) * 5 : Math.round(value * 10) / 10
  return Math.max(0, Math.min(100, rounded))
}
export function newWidget(kind: WidgetKind, index: number, w: number, h: number): Widget {
  return {
    kind,
    x: index < 5 ? 50 : 25 + (index % 2) * 50,
    y: [50, 30, 70, 10, 90, 20, 20, 40, 40, 60, 60, 80][index],
    size: Math.min(maxFont, Math.round(Math.min(w, h) * 0.087)),
    text: 'LUMA',
    color: kind.endsWith('Temp') ? '#64ffd5' : '#ffffff',
    panel: true,
  }
}

// Shared geometry for canvas output and editor hit targets. Keep the full label
// inside the screen even when the user rotates to a narrow portrait display.
export function widgetBox(
  item: Widget,
  w: number,
  h: number,
  measure: (font: string, label: string) => number,
) {
  const size = Math.min(item.size, h * 0.65)
  const font = '700 ' + size + 'px "Segoe UI", sans-serif'
  const sample =
    item.kind === 'text'
      ? item.text || 'M'
      : item.kind === 'clock'
        ? '00:00:00'
        : item.kind.endsWith('Temp')
          ? 'GPU  100°C'
          : item.kind.endsWith('MHz')
            ? 'GPU  9999 MHz'
            : 'GPU  100%'
  const width = Math.min(w, Math.ceil(measure(font, sample) + size * 0.8))
  const height = Math.min(h, Math.ceil(size * 1.46))
  const x = Math.max(width / 2, Math.min(w - width / 2, (item.x * w) / 100))
  const y = Math.max(height / 2, Math.min(h - height / 2, (item.y * h) / 100))
  return { font, size, width, height, x, y }
}
export function paintWidgets(
  c: CanvasRenderingContext2D,
  widgets: Widget[],
  now: Date,
  metrics?: LCDMetrics,
) {
  c.save()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (const item of widgets) {
    const { width, height, x, y, size } = widgetBox(
      item,
      c.canvas.width,
      c.canvas.height,
      (font, label) => {
        c.font = font
        return c.measureText(label).width
      },
    )
    if (item.panel) {
      c.fillStyle = '#070911c9'
      c.beginPath()
      c.roundRect(x - width / 2, y - height / 2, width, height, size * 0.32)
      c.fill()
    }
    c.fillStyle = item.color
    c.fillText(widgetValue(item, now, metrics), x, y - size * 0.04, width - size * 0.55)
  }
  c.restore()
}
