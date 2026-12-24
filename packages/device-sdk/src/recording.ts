export const limit = 240
export type Recording = {
  format: 'luma.leopard'
  version: 1
  hub: 'A' | 'B'
  layout: string
  frames: { ms: number; hex: string }[]
}
export function toHex(packet: Uint8Array) {
  return Array.from(packet, (x) => x.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
}
export class History {
  private layout = ''
  private frames: { now: number; packet: Uint8Array }[] = []
  append(packet: Uint8Array, now: number) {
    if (packet.length === 34) {
      this.frames = []
      this.layout = toHex(packet)
      return
    }
    if (this.frames.length === limit) this.frames.shift()
    this.frames.push({ now, packet: packet.slice() })
  }
  snapshot(hub: 'A' | 'B'): Recording | null {
    if (!this.frames.length) return null
    const start = this.frames[0].now
    return {
      format: 'luma.leopard',
      version: 1,
      hub,
      layout: this.layout,
      frames: this.frames.map(({ now, packet }) => ({
        ms: Math.round(now - start),
        hex: toHex(packet),
      })),
    }
  }
}
