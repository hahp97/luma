// Encode off the UI thread. The caller only transfers one pending bitmap.
const canvas = new OffscreenCanvas(1600, 720)
const ctx = canvas.getContext('2d', { alpha: false })!
const worker = self as unknown as {
  onmessage: (e: MessageEvent<{ source: ImageBitmap; flip: boolean }>) => void
  postMessage: (v: Uint8Array | null, t?: Transferable[]) => void
}
worker.onmessage = async ({ data: { source, flip } }) => {
  try {
    const scale = Math.min(1600 / source.width, 720 / source.height)
    const w = source.width * scale,
      h = source.height * scale
    ctx.setTransform(flip ? -1 : 1, 0, 0, flip ? -1 : 1, 800, 360)
    ctx.fillStyle = '#000'
    ctx.fillRect(-800, -360, 1600, 720)
    ctx.drawImage(source, -w / 2, -h / 2, w, h)
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.78 })
    const bytes = new Uint8Array(await blob.arrayBuffer())
    worker.postMessage(bytes, [bytes.buffer])
  } catch {
    worker.postMessage(null)
  } finally {
    source.close()
  }
}
export {}
