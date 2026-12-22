// Fixed v1.1.0 offline sample profile. No host device discovery or I/O.
import { capacities } from '../../../packages/device-sdk/src/compile'
const layoutHeader = [0x55, 0x25, 0x22, 0, 0, 0, 0, 0, 25]
const payloadSize = capacities.reduce((a, b) => a + b, 0) * 3
const frameHeader = [0x55, 0x25, 0x21, 0, 0, 0, (payloadSize + 1) >> 8, (payloadSize + 1) & 255]
function checkByte(data: Uint8Array, start: number) {
  let sum = 0
  for (let i = start; i < data.length - 1; i++) sum ^= data[i]
  return sum
}
export function layoutPacket() {
  const bytes = new Uint8Array(34)
  bytes.set(layoutHeader)
  for (let i = 0; i < 12; i++) bytes[9 + i] = i
  bytes.set(capacities, 21)
  bytes[33] = checkByte(bytes, 9)
  return bytes
}
export function rgbPacket(frame: number[][]) {
  if (!Array.isArray(frame) || frame.length !== capacities.length) throw Error('Sai số cổng')
  const bytes = new Uint8Array(payloadSize + 9)
  bytes.set(frameHeader)
  let at = 8
  for (const [i, n] of capacities.entries()) {
    const row = frame[i]
    if (!Array.isArray(row) || row.length !== n) throw Error('Sai độ dài dải LED')
    for (const color of row) {
      if (!Number.isInteger(color) || color < 0 || color > 0xffffff) throw Error('Sai màu RGB24')
      bytes[at++] = color >>> 16
      bytes[at++] = color >>> 8
      bytes[at++] = color
    }
  }
  bytes[at] = checkByte(bytes, 8)
  return bytes
}
// A deliberately narrow receiver. Never accepts control, PWM or firmware commands.
export class LeopardEmulator {
  private ready = false
  private connected = true
  private holder: 'none' | 'vendor' | 'luma' = 'none'
  private image: number[][] | null = null
  get online() {
    return this.connected
  }
  get owner() {
    return this.holder
  }
  get frame() {
    return this.image
  }
  plug(value: boolean) {
    this.connected = value
    if (!value) {
      this.holder = 'none'
      this.ready = false
      this.image = null
    }
  }
  claim(owner: 'vendor' | 'luma') {
    if (!this.connected || this.holder !== 'none') return false
    this.holder = owner
    this.ready = false
    return true
  }
  release(owner: 'vendor' | 'luma') {
    if (this.holder !== owner) return
    this.holder = 'none'
    this.ready = false
  }
  receive(bytes: Uint8Array) {
    if (!this.connected || this.holder !== 'luma') throw Error('Chưa có quyền ghi')
    if (bytes.length === 34 && layoutPacket().every((v, i) => v === bytes[i])) {
      this.ready = true
      return
    }
    if (!this.ready) throw Error('Thiếu gói bố trí hợp lệ')
    if (
      bytes.length !== payloadSize + 9 ||
      !frameHeader.every((v, i) => v === bytes[i]) ||
      checkByte(bytes, 8) !== bytes[bytes.length - 1]
    )
      throw Error('Khung RGB sai độ dài, tiêu đề hoặc checksum')
    let i = 8
    this.image = capacities.map((n) =>
      Array.from({ length: n }, () => (bytes[i++] << 16) | (bytes[i++] << 8) | bytes[i++]),
    )
  }
}
