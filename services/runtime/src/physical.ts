import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import path from 'node:path'
import fs from 'node:fs'
import type { Output, OutputOptions, OutputState } from '../../../packages/device-sdk/src'

export function settings(o: OutputOptions) {
  if (
    !o ||
    ![12, 18, 24].includes(o.rate) ||
    !Number.isInteger(o.level) ||
    o.level < 1 ||
    o.level > 100 ||
    !Number.isInteger(o.source) ||
    o.source < 0 ||
    o.source > 5
  )
    throw Error('Invalid LED controls')
  if (
    o.source === 5 &&
    (!Array.isArray(o.custom) ||
      o.custom.length !== 88 ||
      Array.from(o.custom).some((c) => !Number.isInteger(c) || c < 0 || c > 0xffffff))
  )
    throw Error('Invalid LED map')
  return o
}
// Unattended workspace recall must never select a brighter first frame.
export function startBrightness(value: number, chosen: number | null) {
  return chosen === value ? value : Math.min(5, value)
}
export function pixels(frame: number[][], o: OutputOptions, master = 100) {
  const src = frame[o.source]
  const extra =
    o.source === 5
      ? o.custom!
      : Array.from({ length: 88 }, (_, i) => src[Math.floor((i * src.length) / 88)])
  const buf = Buffer.alloc(1104)
  let n = 0
  for (const row of [...frame, extra]) {
    // Mirrored strips already carry master brightness. Hand-painted port 6 bypasses them.
    const level = row === extra && o.source === 5 ? (o.level * master) / 100 : o.level
    for (const c of row)
      for (const shift of [16, 8, 0]) buf[n++] = Math.round((((c >> shift) & 255) * level) / 100)
  }
  if (n !== 1104) throw Error('Invalid LED count')
  return buf
}
export function matchModel(raw: string) {
  const all = Object.values(JSON.parse(JSON.parse(raw).deviceConfig)) as {
    model: string
    version: string
    lampEffectConfig: { fillCount: number[] }
  }[]
  if (
    all.length !== 1 ||
    all[0].model !== 'HID_LIGHT_1A86_8042' ||
    String(all[0].version) !== '1.2' ||
    all[0].lampEffectConfig.fillCount.join(',') !== '60,20,120,20,60,88,0,0,0,0,0,0'
  )
    throw Error('Unsupported Leopard layout')
}
export class Physical {
  status: OutputState = { active: false, ready: false, frames: 0, error: '' }
  owner = -1
  private proc?: ChildProcessWithoutNullStreams
  private timer?: NodeJS.Timeout
  private lastInput = 0
  private pending = 0
  private started = 0
  private options: OutputOptions = { level: 5, rate: 24, source: 2 }
  constructor(
    private id: Output,
    private read: () => number[][],
    private notify: () => void,
    private master: () => number = () => 100,
  ) {}
  configure(o: OutputOptions) {
    this.options = settings(o)
  }
  stop(error = '') {
    this.owner = -1
    clearInterval(this.timer)
    const child = this.proc
    this.proc = undefined
    if (child) {
      child.stdin.end()
      setTimeout(() => {
        if (child.exitCode === null) child.kill()
      }, 600).unref()
    }
    this.pending = 0
    this.status = { ...this.status, active: false, ready: false, error }
    this.notify()
  }
  start(owner: number, o?: OutputOptions, onReady?: () => void) {
    if (this.proc) throw Error('Already connected')
    if (this.id === 'led') {
      this.configure(o!)
      try {
        matchModel(
          fs.readFileSync(
            path.join(process.env.APPDATA!, 'Jungle_Leopard_Display', 'config.json'),
            'utf8',
          ),
        )
      } catch {
        return this.stop('Check Leopard profile · 60/20/120/20/60/88')
      }
    }
    this.owner = owner
    const child = (this.proc = spawn(
      path.resolve(__dirname, '../LumaOutput.exe'),
      [this.id === 'led' ? 'hub' : 'screen'],
      { windowsHide: true },
    ))
    this.status = { active: true, ready: false, frames: 0, error: '' }
    this.started = this.lastInput = Date.now()
    let reason = '',
      next = 0,
      last = 0
    const fail = () => {
      if (child === this.proc) this.stop(reason || 'Connection lost')
    }
    child.stderr.on('data', (d) => (reason = String(d).trim().slice(0, 100)))
    child.on('error', fail)
    child.stdin.on('error', fail)
    child.on('close', fail)
    createInterface({ input: child.stdout }).on('line', (line) => {
      if (child !== this.proc) return
      if (line === 'READY' && !this.status.ready) {
        onReady?.()
        this.status.ready = true
        this.notify()
      }
      if (line === 'OK') {
        this.status.frames++
        this.pending = 0
        if (Date.now() - last > 1000) {
          last = Date.now()
          this.notify()
        }
      }
      if (line.startsWith('RX ') && !/^RX \d+ 55-04-02-00-00/.test(line))
        this.stop('Unexpected LED reply')
    })
    this.timer = setInterval(
      () => {
        const now = Date.now()
        if (this.id === 'lcd' && now - this.lastInput > 7500) return this.stop('LCD source inactive')
        if (
          (!this.status.ready && now - this.started > 7000) ||
          (this.pending && now - this.pending > 2000)
        )
          return this.stop('Output timeout')
        if (this.id === 'led' && this.status.ready && !this.pending && now >= next) {
          next = Math.max(next + 1000 / this.options.rate, now + 500 / this.options.rate)
          this.send(pixels(this.read(), this.options, this.options.source === 5 ? this.master() : 100))
        }
      },
      this.id === 'led' ? 5 : 250,
    )
    this.notify()
  }
  send(data: Uint8Array) {
    if (!this.proc || !this.status.ready || this.pending) return false
    if (!(data instanceof Uint8Array) || data.length > 1600000 || data.length < 128)
      throw Error('Invalid payload')
    const size = Buffer.alloc(3)
    size.writeUIntLE(data.length, 0, 3)
    this.pending = this.lastInput = Date.now()
    this.proc.stdin.write(Buffer.concat([size, data]))
    return true
  }
}
