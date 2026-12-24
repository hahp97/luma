import { limit, type Recording } from '../../../packages/device-sdk/src/recording'
import { LeopardEmulator } from './leopard'
import { capacities } from '../../../packages/device-sdk/src/compile'
export const maxBytes = 512 * 1024
function decode(value: unknown, size: number) {
  if (typeof value !== 'string' || value.length !== size * 2 || !/^[a-f0-9]+$/i.test(value))
    throw Error('Sai kích thước hoặc ký tự hex')
  return Uint8Array.from(value.match(/../g)!, (s) => parseInt(s, 16))
}
export function replay(raw: string) {
  if (new TextEncoder().encode(raw).length > maxBytes) throw Error('Tệp vượt 512 KiB')
  let input: Recording
  try {
    input = JSON.parse(raw)
  } catch {
    throw Error('JSON không hợp lệ')
  }
  if (
    input?.format !== 'luma.leopard' ||
    input.version !== 1 ||
    !['A', 'B'].includes(input.hub) ||
    !Array.isArray(input.frames) ||
    !input.frames.length ||
    input.frames.length > limit
  )
    throw Error('Cần bản ghi Luma Leopard v1 gồm 1–240 khung')
  const receiver = new LeopardEmulator()
  receiver.claim('luma')
  const layout = decode(input.layout, 34)
  try {
    receiver.receive(layout)
  } catch {
    throw Error('Bố trí không khớp hồ sơ 5 cổng')
  }
  let previous = -1
  const frames = input.frames.map((entry, i) => {
    try {
      if (
        !entry ||
        !Number.isSafeInteger(entry.ms) ||
        entry.ms < previous ||
        entry.ms < 0 ||
        (!i && entry.ms !== 0)
      )
        throw Error('Mốc thời gian không hợp lệ')
      const packet = decode(entry.hex, 849)
      receiver.receive(packet)
      previous = entry.ms
      return { ms: entry.ms, packet, colors: receiver.frame! }
    } catch (e) {
      throw Error('Khung ' + (i + 1) + ' · ' + (e instanceof Error ? e.message : 'Dữ liệu lỗi'))
    }
  })
  const recording: Recording = {
    format: 'luma.leopard',
    version: 1,
    hub: input.hub,
    layout: input.layout,
    frames: input.frames.map(({ ms, hex }) => ({ ms, hex })),
  }
  return { recording, frames, layout }
}
export function rgbOffset(port: number, index: number) {
  if (
    !Number.isInteger(port) ||
    !Number.isInteger(index) ||
    !capacities[port] ||
    index < 0 ||
    index >= capacities[port]
  )
    throw Error('Địa chỉ LED ngoài giới hạn')
  return 8 + 3 * (capacities.slice(0, port).reduce((n, x) => n + x, 0) + index)
}
