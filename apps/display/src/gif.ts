import { minLength } from './videoModel'

const maxBytes = 64 * 1024 * 1024
const maxDuration = 60_000

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted()
    const abort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, ms)
    signal.addEventListener('abort', abort, { once: true })
  })
}

// Record one cycle. The regular LCD player handles looping, trim and playback rate.
export async function convertGif(
  file: File,
  signal: AbortSignal,
  progress: (percent: number) => void,
): Promise<File> {
  signal.throwIfAborted()
  if (file.size > maxBytes) throw Error('gif-limit')
  const data = await file.arrayBuffer()
  signal.throwIfAborted()
  const header = new DataView(data)
  if (data.byteLength < 13 || !/^GIF8[79]a$/.test(new TextDecoder().decode(new Uint8Array(data, 0, 6))))
    throw Error('format')
  const width = header.getUint16(6, true)
  const height = header.getUint16(8, true)
  if (!width || !height || Math.max(width, height) > 4096 || width * height > 3840 * 2160)
    throw Error('gif-limit')

  const mimeType = ['video/webm;codecs=vp8', 'video/webm;codecs=vp9'].find((type) =>
    MediaRecorder.isTypeSupported(type),
  )
  if (!mimeType || typeof ImageDecoder === 'undefined') throw Error('format')
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw Error('format')
  const failure = new AbortController()
  const stop = AbortSignal.any([signal, failure.signal, AbortSignal.timeout(maxDuration + 15_000)])
  const decoder = new ImageDecoder({ type: 'image/gif', data, preferAnimation: true, transfer: [data] })
  const cancel = () => decoder.close()
  stop.addEventListener('abort', cancel, { once: true })
  let stream: MediaStream | undefined
  let recorder: MediaRecorder | undefined
  try {
    await decoder.tracks.ready
    const count = decoder.tracks.selectedTrack?.frameCount
    if (!count) throw Error('format')
    if (count > 3000) throw Error('gif-limit')
    stream = canvas.captureStream(60)
    const writer = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: Math.min(7_000_000, Math.max(1_000_000, width * height * 4)),
    })
    recorder = writer
    const chunks: Blob[] = []
    writer.ondataavailable = ({ data }) => {
      if (data.size) chunks.push(data)
    }
    writer.onerror = () => failure.abort(Error('format'))

    let start = 0
    let elapsed = 0
    let total = count
    progress(0)
    for (let index = 0; index < total; index++) {
      stop.throwIfAborted()
      // Chromium applies GIF disposal rules, so each VideoFrame is a full composited image.
      const { image } = await decoder.decode({ frameIndex: index % count })
      try {
        const ms = image.duration ? image.duration / 1000 : count === 1 ? 1000 : 100
        elapsed += ms < 20 ? 100 : ms
        if (elapsed > maxDuration) throw Error('gif-limit')
        if (index === 0) {
          writer.start(1000)
          start = performance.now()
        }
        // Use absolute deadlines so decode and paint time don't accumulate across frames.
        // Redraw long holds so the WebM's final timestamp includes the last frame.
        // Keep a very short animation above the LCD player minimum by capturing
        // complete cycles instead of stretching just the final frame.
        if (index + 1 === count) total = count * Math.ceil((minLength * 1000 + 50) / elapsed)
        const end = start + elapsed
        do {
          ctx.fillRect(0, 0, width, height)
          ctx.drawImage(image, 0, 0, width, height)
          await wait(Math.min(33, end - performance.now()), stop)
        } while (performance.now() < end - 1)
      } finally {
        image.close()
      }
      progress(Math.min(99, Math.floor((100 * (index + 1)) / count)))
    }
    await new Promise<void>((resolve, reject) => {
      stop.throwIfAborted()
      const abort = () => reject(stop.reason)
      stop.addEventListener('abort', abort, { once: true })
      writer.onstop = () => {
        stop.removeEventListener('abort', abort)
        resolve()
      }
      writer.stop()
    })
    if (!chunks.length) throw Error('format')
    const name = file.name.replace(/\.gif$/i, '').slice(0, 250) + '.webm'
    progress(100)
    return new File(chunks, name, { type: 'video/webm' })
  } finally {
    stop.removeEventListener('abort', cancel)
    decoder.close()
    if (recorder?.state === 'recording') recorder.stop()
    stream?.getTracks().forEach((track) => track.stop())
    canvas.width = canvas.height = 0
  }
}
