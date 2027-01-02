// Minimal single-track WebM for local VP8 frames. Element identifiers follow
// https://www.matroska.org/technical/elements.html and https://www.webmproject.org/docs/container/
function uint(value: number, length = 1) {
  if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid WebM integer')
  while (value >= 256 ** length) length++
  const bytes = new Uint8Array(length)
  for (let i = length - 1; i >= 0; i--) {
    bytes[i] = value % 256
    value = Math.floor(value / 256)
  }
  return bytes
}
function element(id: number, ...parts: BlobPart[]) {
  const payload = new Blob(parts)
  let length = 1
  while (payload.size >= 2 ** (7 * length) - 1) length++
  const size = uint(2 ** (7 * length) + payload.size, length)
  return new Blob([uint(id), size, payload])
}
const numberElement = (id: number, value: number) => element(id, uint(value))
const header = element(
  0x1a45dfa3,
  numberElement(0x4286, 1),
  numberElement(0x42f7, 1),
  numberElement(0x42f2, 4),
  numberElement(0x42f3, 8),
  element(0x4282, 'webm'),
  numberElement(0x4287, 4),
  numberElement(0x4285, 2),
)

// Each keyframe starts a cluster. Millisecond timestamps and cues make seeking
// independent of how long the machine spent painting or compressing a frame.
export class WebmTrack {
  private chunks: Blob[] = []
  private blocks: Blob[] = []
  private cues: Blob[] = []
  private offset = 0
  private start = -1
  private last = -1
  private bytes = 0
  private append(part: Blob) {
    this.chunks.push(part)
    this.offset += part.size
  }
  constructor(width: number, height: number, durationMs: number, fps: number) {
    const duration = new ArrayBuffer(8)
    new DataView(duration).setFloat64(0, durationMs)
    this.append(
      element(
        0x1549a966,
        numberElement(0x2ad7b1, 1000000),
        element(0x4489, duration),
        element(0x4d80, 'Luma'),
        element(0x5741, 'Luma'),
      ),
    )
    this.append(
      element(
        0x1654ae6b,
        element(
          0xae,
          numberElement(0xd7, 1),
          numberElement(0x73c5, 1),
          numberElement(0x83, 1),
          numberElement(0x9c, 0),
          numberElement(0x23e383, Math.round(1e9 / fps)),
          element(0x86, 'V_VP8'),
          element(0xe0, numberElement(0xb0, width), numberElement(0xba, height)),
        ),
      ),
    )
  }
  private flush() {
    if (!this.blocks.length) return
    this.cues.push(
      element(
        0xbb,
        numberElement(0xb3, this.start),
        element(0xb7, numberElement(0xf7, 1), numberElement(0xf1, this.offset)),
      ),
    )
    this.append(element(0x1f43b675, numberElement(0xe7, this.start), ...this.blocks))
    this.blocks = []
  }
  push(chunk: EncodedVideoChunk) {
    const ms = Math.round(chunk.timestamp / 1000)
    const key = chunk.type === 'key'
    if (ms <= this.last || (this.start < 0 && !key)) throw Error('Out of order VP8 frame')
    this.last = ms
    if (key) {
      this.flush()
      this.start = ms
    }
    const relative = ms - this.start
    if (relative > 32767) throw Error('Keyframe interval')
    this.bytes += chunk.byteLength
    if (this.bytes > 384 * 1024 * 1024) throw Error('WebM size limit')
    const block = new Uint8Array(4 + chunk.byteLength)
    block.set([0x81, relative >> 8, relative & 255, key ? 0x80 : 0])
    chunk.copyTo(block.subarray(4))
    this.blocks.push(element(0xa3, block))
  }
  finish() {
    if (!this.bytes) throw Error('Empty WebM')
    this.flush()
    const segment = element(0x18538067, ...this.chunks, element(0x1c53bb6b, ...this.cues))
    return new Blob([header, segment], { type: 'video/webm' })
  }
}
