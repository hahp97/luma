import {
  defaultRate,
  rates,
  type LinkMode,
  type ManagerCommand,
  type ManagerState,
  type Rate,
  type Trace,
} from '../../../packages/device-sdk/src/manager'
import { LeopardEmulator, layoutPacket, rgbPacket } from '../../../drivers/virtual/src/leopard'

const timeoutMs = 450
const same = (a: number[][] | null, b: number[][]) =>
  a !== null &&
  a.length === b.length &&
  a.every((row, i) => row.length === b[i].length && row.every((v, j) => v === b[i][j]))
const hex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase()
import { History } from '../../../packages/device-sdk/src/recording'
export class DeviceManager {
  private readonly history = new History()
  recording(hub: 'A' | 'B') {
    return this.history.snapshot(hub)
  }
  private readonly hub = new LeopardEmulator()
  private mode: LinkMode = 'simulation'
  private rate: Rate = defaultRate
  private log: Trace[] = []
  private sequence = 0
  private frames = 0
  private bytes = 0
  private replaced = 0
  private errors = 0
  private lastIssue = ''
  private pending: number[][] | null = null
  private deadline = 0
  private delay = 0
  private bandwidth = 0
  private flight: { frame: number[][]; packet: Uint8Array; due: number } | null = null
  get limit() {
    return this.rate
  }
  get live() {
    return this.mode === 'exclusive'
  }
  private expires: number | null = null
  private lastLog = -Infinity
  private times: number[] = []
  constructor() {
    this.record('state', 'Mô phỏng cục bộ · không kết nối phần cứng')
  }
  private record(kind: Trace['kind'], text: string, packet?: Uint8Array) {
    const entry: Trace = { id: ++this.sequence, time: Date.now(), kind, text }
    if (packet) {
      entry.bytes = packet.length
      entry.sample =
        Array.from(packet.slice(0, 14), hex).join(' ') + ' … ' + hex(packet[packet.length - 1])
    }
    this.log = [entry, ...this.log.slice(0, 59)]
  }
  private warn(text: string) {
    this.lastIssue = text
    this.record('warning', text)
  }
  private drop() {
    this.flight = null
    this.hub.release('luma')
    this.pending = null
    this.expires = null
    this.times = []
    this.deadline = 0
    this.lastLog = -Infinity
  }
  private fail(text: string) {
    this.drop()
    this.mode = 'standby'
    this.errors++
    this.lastIssue = text
    this.record('error', text)
  }
  // No retries, including after a connection loss or a simulated process crash.
  close() {
    this.drop()
    this.mode = 'simulation'
    this.lastIssue = ''
    this.record('state', 'Đã dừng phiên Luma · chỉ xem trước')
  }
  private transmit(packet: Uint8Array, now: number) {
    this.hub.receive(packet)
    this.history.append(packet, now)
    this.bytes += packet.length
    if (packet.length === 34) {
      this.record('layout', 'Bố trí · 60 / 20 / 120 / 20 / 60', packet)
      return
    }
    this.frames++
    this.times.push(now)
    this.times = this.times.filter((t) => now - t < 1000)
    if (now - this.lastLog >= 1000) {
      this.record('rgb', 'RGB #' + this.frames + ' · 280 địa chỉ', packet)
      this.lastLog = now
    }
  }
  command(cmd: ManagerCommand, now: number) {
    switch (cmd.action) {
      case 'delay':
      case 'bandwidth': {
        const options = cmd.action === 'delay' ? [0, 20, 50, 100, 200] : [0, 8, 16, 32, 64]
        if (!options.includes(cmd.value)) throw Error('Invalid link profile')
        this[cmd.action] = cmd.value
        this.record(
          'state',
          this.delay + ' ms · ' + (this.bandwidth ? this.bandwidth + ' KiB/s' : 'Không giới hạn'),
        )
        break
      }
      case 'rate':
        if (!rates.includes(cmd.value)) throw Error('Mức FPS không hợp lệ')
        if (this.rate === cmd.value) break
        this.rate = cmd.value
        const last = this.times.at(-1)
        this.deadline = last === undefined ? now : Math.max(now, last + 1000 / this.rate)
        this.record('state', 'Giới hạn ' + this.rate + ' FPS')
        break
      case 'standby':
        if (this.mode === 'exclusive') throw Error('Cần nhả hub trước')
        this.mode = 'standby'
        this.lastIssue = ''
        this.record('state', 'Chờ kết nối · chưa gửi dữ liệu')
        break
      case 'claim':
        if (this.mode !== 'standby') throw Error('Chỉ được kết nối từ chế độ chờ')
        if (!this.hub.online) {
          this.warn('Hub ảo đang ngắt kết nối.')
          break
        }
        if (!this.hub.claim('luma')) {
          this.warn('Cổng bận · app hãng ảo đang giữ quyền.')
          break
        }
        this.lastIssue = ''
        this.mode = 'exclusive'
        this.record('state', 'Luma đã nhận quyền LED độc quyền')
        this.transmit(layoutPacket(), now)
        this.deadline = now
        break
      case 'release':
        this.drop()
        this.mode = 'standby'
        this.lastIssue = ''
        this.record('state', 'Đã nhả quyền Luma · chờ kết nối')
        break
      case 'reset':
        this.close()
        break
      case 'clear':
        this.log = []
        this.errors = 0
        break
      case 'plug':
        if (typeof cmd.value !== 'boolean') throw Error('Sai trạng thái hub')
        this.hub.plug(cmd.value)
        this.lastIssue = ''
        if (!cmd.value && this.mode === 'exclusive')
          this.fail('Mất kết nối · đã dừng gửi và hủy hàng đợi.')
        else this.record('state', cmd.value ? 'Hub đã trở lại · không tự kết nối' : 'Đã rút hub ảo')
        break
      case 'vendor':
        if (typeof cmd.value !== 'boolean') throw Error('Sai trạng thái app hãng')
        if (cmd.value) {
          if (!this.hub.online) {
            this.warn('Hub ảo đang ngắt kết nối.')
            break
          }
          if (this.hub.owner === 'vendor') break
          if (!this.hub.claim('vendor')) {
            this.warn('App hãng ảo bị từ chối · Luma vẫn giữ cổng.')
            break
          }
          this.record('state', 'App hãng ảo đã giữ cổng')
        } else {
          this.hub.release('vendor')
          this.record('state', 'App hãng ảo đã thoát')
        }
        this.lastIssue = ''
        break
      case 'fail': {
        if (this.mode !== 'exclusive' || this.expires !== null)
          throw Error('Cần phiên LED ảo đang hoạt động')
        if (cmd.value === 'timeout') {
          this.flight = null
          this.expires = now + timeoutMs
          this.pending = null
          this.record('warning', 'Mô phỏng hub im lặng · chờ ' + timeoutMs + ' ms')
        } else if (cmd.value === 'crash') this.fail('Mô phỏng Luma dừng đột ngột · đã nhả quyền.')
        else if (cmd.value === 'corrupt') {
          if (!this.hub.frame) throw Error('Chưa có khung để thử')
          const bad = rgbPacket(this.hub.frame)
          bad[8] ^= 1
          try {
            this.hub.receive(bad)
          } catch {
            this.record('warning', 'Hub từ chối khung sai checksum', bad)
            this.fail('Sai checksum · đã ngừng gửi.')
            break
          }
          throw Error('Bộ mô phỏng chấp nhận dữ liệu sai')
        } else throw Error('Tình huống không hợp lệ')
        break
      }
      default:
        throw Error('Lệnh quản lý không hợp lệ')
    }
  }
  // Only the newest changed frame can be pending. Missed intervals never queue a burst.
  offer(frame: number[][], now: number) {
    if (this.mode !== 'exclusive' || this.expires !== null) return
    if (!same(this.pending, frame)) {
      if (this.pending) this.replaced++
      const latest = this.flight?.frame ?? (this.lastLog === -Infinity ? null : this.hub.frame)
      this.pending = same(latest, frame) ? null : frame
    }
    this.advance(now)
  }
  advance(now: number) {
    if (this.mode !== 'exclusive') return
    if (this.expires !== null) {
      if (now >= this.expires) this.fail('Quá thời gian chờ 450 ms · đã nhả quyền.')
      return
    }
    if (this.flight) {
      if (now < this.flight.due) return
      this.transmit(this.flight.packet, now)
      this.flight = null
      if (this.pending && same(this.hub.frame, this.pending)) this.pending = null
    }
    if (!this.pending || now < this.deadline) return
    this.times = this.times.filter((t) => now - t < 1000)
    if (this.times.length >= this.rate) {
      this.deadline = this.times[this.times.length - this.rate] + 1000
      return
    }
    const frame = this.pending
    this.pending = null
    const period = 1000 / this.rate
    this.deadline = Math.max(this.deadline + period, now + period * 0.5)
    try {
      const packet = rgbPacket(frame)
      const wait = this.delay + (this.bandwidth ? (packet.length * 1000) / (1024 * this.bandwidth) : 0)
      if (wait) this.flight = { frame, packet, due: now + wait }
      else this.transmit(packet, now)
    } catch {
      this.fail('Khung LED không hợp lệ · đã nhả quyền.')
    }
  }
  nextWake(now: number) {
    if (this.expires !== null) return this.expires
    if (this.flight) return this.flight.due
    if (this.pending) return this.deadline
    const last = this.times.at(-1)
    return last !== undefined && last + 1000 > now ? last + 1000 : null
  }
  status(now: number): ManagerState {
    return {
      delay: this.delay,
      bandwidth: this.bandwidth,
      mode: this.mode,
      owner: this.hub.owner,
      online: this.hub.online,
      rate: this.rate,
      waiting: this.expires !== null,
      fps: this.times.filter((t) => now - t < 1000).length,
      frames: this.frames,
      bytes: this.bytes,
      replaced: this.replaced,
      errors: this.errors,
      lastIssue: this.lastIssue,
      logs: this.log,
      received: this.hub.frame,
    }
  }
}
