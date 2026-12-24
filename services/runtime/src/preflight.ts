import { DeviceManager } from './deviceManager'
import { LeopardEmulator, layoutPacket, rgbPacket } from '../../../drivers/virtual/src/leopard'

// Intentionally independent from the active sessions and the driver's capacity table.
export function preflight() {
  const rows = [60, 20, 120, 20, 60].map((n, i) => Array<number>(n).fill(0x102030 + i))
  const checks: { name: string; ok: boolean }[] = []
  function check(name: string, run: () => boolean) {
    try {
      checks.push({ name, ok: run() })
    } catch {
      checks.push({ name, ok: false })
    }
  }
  check(
    'Layout · 34 byte',
    () =>
      Buffer.from(layoutPacket()).toString('hex') ===
      '552522000000000019000102030405060708090a0b3c1478143c0000000000000078',
  )
  check('RGB · 280 LED / 5 cổng', () => {
    const expected = Buffer.from([
      85,
      37,
      33,
      0,
      0,
      0,
      3,
      73,
      ...rows.flatMap((r, i) => r.flatMap(() => [16, 32, 48 + i])),
      0,
    ])
    const hub = new LeopardEmulator()
    hub.claim('luma')
    hub.receive(layoutPacket())
    const packet = rgbPacket(rows)
    hub.receive(packet)
    return expected.equals(packet) && JSON.stringify(hub.frame) === JSON.stringify(rows)
  })
  check('Chặn sai thứ tự, lệnh lạ và lỗi XOR', () => {
    const hub = new LeopardEmulator()
    hub.claim('luma')
    const reject = (p: Uint8Array) => {
      try {
        hub.receive(p)
        return false
      } catch {
        return true
      }
    }
    const packet = rgbPacket(rows)
    if (!reject(packet)) return false
    hub.receive(layoutPacket())
    const other = packet.slice()
    other[2] = 255
    packet[8] ^= 1
    return reject(other) && reject(packet)
  })
  check('App hãng giữ trước · 0 byte gửi', () => {
    const m = new DeviceManager()
    m.command({ op: 'manager', action: 'standby' }, 0)
    m.command({ op: 'manager', action: 'vendor', value: true }, 1)
    m.command({ op: 'manager', action: 'claim' }, 2)
    m.offer(rows, 3)
    return m.status(3).owner === 'vendor' && m.status(3).bytes === 0
  })
  check('Luma giữ trước · chặn phiên thứ hai', () => {
    const m = claimed()
    m.command({ op: 'manager', action: 'vendor', value: true }, 1)
    return m.status(1).owner === 'luma' && !!m.status(1).lastIssue
  })
  check('24 FPS · bỏ khung trùng', () => {
    const m = claimed()
    for (let i = 0; i < 1000; i++) m.offer([[i, ...rows[0].slice(1)], ...rows.slice(1)], i)
    if (m.status(999).frames !== 24) return false
    // Flush the pending update after the one-second measurement window.
    m.advance(1100)
    const n = m.status(1100).frames
    m.offer([[999, ...rows[0].slice(1)], ...rows.slice(1)], 1200)
    return n === 25 && m.status(1200).frames === n
  })
  check('Timeout 450 ms · không tự giành lại', () => {
    const m = claimed()
    m.offer(rows, 0)
    m.command({ op: 'manager', action: 'fail', value: 'timeout' }, 1)
    m.advance(450)
    if (!m.status(450).waiting) return false
    m.advance(451)
    m.offer(rows, 900)
    return m.status(900).owner === 'none' && m.status(900).frames === 1
  })
  return checks
}
function claimed() {
  const m = new DeviceManager()
  m.command({ op: 'manager', action: 'standby' }, 0)
  m.command({ op: 'manager', action: 'claim' }, 0)
  return m
}
