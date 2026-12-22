import {
  modes,
  type Mode,
  type Snapshot,
  type DeviceDriver,
} from '../../../packages/device-sdk/src/index'

export type Render = (colors: number[], brightness: number, offset: number) => number[]
import { capacities as sizes } from '../../../packages/device-sdk/src/compile'
const palette = [0x62f4ce, 0x45dfed, 0x5da0ff, 0xa88dff, 0xf38aca]
function integer(value: unknown, max: number) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > max)
    throw Error('Invalid number')
  return value
}
// Simulation only. The RGB and PWM maps are deliberately independent.
export class VirtualDevice implements DeviceDriver {
  private pixels = sizes.map((count, p) =>
    Array.from({ length: count }, (_, i) => palette[(Math.floor(i / 4) + p) % 5]),
  )
  private levels = Array<number>(10).fill(45)
  private mode: Mode = 'independent'
  private brightness = 85
  private caption = 'LUMA'
  private animate = false
  private step = 0
  private revision = 0
  private preview: number[][] | null = null
  private studioFrame: number[][] | null = null
  // The player writes a separate layer so calibration and preview can release it without losing elapsed time.
  setStudio(frame: number[][] | null) {
    this.studioFrame = frame
    this.revision++
  }
  constructor(private render: Render) {}
  read(): Snapshot {
    const visible = this.preview ?? this.studioFrame
    return {
      kind: 'virtual',
      revision: this.revision,
      brightness: this.brightness,
      mode: this.mode,
      caption: this.caption,
      animate: this.animate,
      duties: this.levels.map((value, i) =>
        this.mode === 'shared' ? this.levels[0] : this.mode === 'first' && i > 0 ? null : value,
      ),
      frame: visible
        ? visible.map((strip) => this.render(strip, this.brightness, 0))
        : this.pixels.map((strip) => this.render(strip, this.brightness, this.step)),
    }
  }
  tick() {
    if (!this.animate) return false
    this.step = (this.step + 1) % 120
    this.revision++
    return true
  }
  run(input: unknown) {
    if (!input || typeof input !== 'object') throw Error('Invalid request')
    const c = input as Record<string, unknown>
    switch (c.op) {
      case 'preview': {
        if (c.value === null) {
          this.preview = null
          break
        }
        if (!Array.isArray(c.value) || c.value.length !== sizes.length) throw Error('Invalid port count')
        this.preview = c.value.map((row, i) => {
          if (!Array.isArray(row) || row.length !== sizes[i]) throw Error('Invalid port length')
          return Array.from(row, (v) => integer(v, 0xffffff))
        })
        break
      }
      case 'pixel':
      case 'fill': {
        const row = this.pixels[integer(c.port, this.pixels.length - 1)]
        const color = integer(c.color, 0xffffff)
        if (c.op === 'pixel')
          row[(integer(c.index, row.length - 1) + row.length - (this.step % row.length)) % row.length] =
            color
        else row.fill(color)
        break
      }
      case 'speed': {
        const p = integer(c.port, 9)
        if (this.mode !== 'independent' && p !== 0) throw Error('Channel unavailable')
        this.levels[p] = integer(c.value, 100)
        break
      }
      case 'mode':
        if (!modes.includes(c.value as Mode)) throw Error('Unknown topology')
        this.mode = c.value as Mode
        break
      case 'caption':
        if (typeof c.value !== 'string' || c.value.length > 24) throw Error('Invalid caption')
        this.caption = c.value
        break
      case 'brightness':
        this.brightness = integer(c.value, 100)
        break
      case 'animate':
        if (typeof c.value !== 'boolean') throw Error('Invalid animation')
        this.animate = c.value
        break
      default:
        throw Error('No such operation')
    }
    this.revision++
  }
}
