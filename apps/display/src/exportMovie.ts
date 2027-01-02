import type { LCDMetrics } from './widgets'
import { paintLCD } from './render'
import { dimensions, type LCDProfile } from './lcd'
import { WebmTrack } from './webm'

// A separate decoder keeps exports independent from the preview, even after
// switching tabs. The input clock stays paused until each target frame is ready.
export async function exportMovie(
  source: HTMLVideoElement,
  p: LCDProfile,
  en: boolean,
  accent: () => string,
  signal: AbortSignal,
  progress: (percent: number) => void,
  metrics?: () => LCDMetrics | undefined,
) {
  const clip = p.clip
  if (!clip || !source.currentSrc.startsWith('blob:')) throw Error('Missing video')
  const duration = (clip.end - clip.start) / clip.speed
  if (duration > 300) throw Error('Length')
  signal.throwIfAborted()
  const [width, height] = dimensions(p)
  const fps = 24
  const frames = Math.ceil(duration * fps)
  const track = new WebmTrack(width, height, duration * 1000, fps)
  const failed = new AbortController()
  const stop = AbortSignal.any([signal, failed.signal])
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d', { alpha: false, willReadFrequently: true })
  const encoder = new VideoEncoder({
    output: (chunk) => {
      try {
        track.push(chunk)
      } catch (e) {
        failed.abort(e)
      }
    },
    error: (e) => failed.abort(e),
  })
  video.onerror = () => failed.abort(Error('Cannot decode media'))
  function waitFor(type: 'loadeddata' | 'seeked', time = 0) {
    return new Promise<void>((resolve, reject) => {
      stop.throwIfAborted()
      // A background tab may coalesce seek notifications. Test the decoder's
      // actual state before treating an absent event as a failed read.
      const complete = () =>
        video.readyState >= 2 &&
        !video.seeking &&
        (type === 'loadeddata' || Math.abs(video.currentTime - time) < 0.005)
      const poll = setInterval(() => {
        if (complete()) ready()
      }, 100)
      const limit = setTimeout(() => {
        if (complete()) ready()
        else {
          cleanup()
          reject(Error('Video ' + type + ' timeout'))
        }
      }, 30000)
      function cleanup() {
        clearTimeout(limit)
        clearInterval(poll)
        stop.removeEventListener('abort', abort)
        video.removeEventListener(type, ready)
      }
      function abort() {
        cleanup()
        reject(stop.reason)
      }
      function ready() {
        cleanup()
        resolve()
      }
      video.addEventListener(type, ready, { once: true })
      if (type === 'seeked') video.currentTime = time
      else video.src = source.currentSrc
      stop.addEventListener('abort', abort, { once: true })
    })
  }
  try {
    encoder.configure({
      codec: 'vp8',
      width,
      height,
      framerate: fps,
      bitrate: Math.min(9000000, Math.max(1500000, width * height * 4)),
      latencyMode: 'quality',
    })
    await waitFor('loadeddata')
    const base = Date.now()
    for (let i = 0; i < frames; i++) {
      stop.throwIfAborted()
      const time = clip.start + (i / fps) * clip.speed
      if (Math.abs(time - video.currentTime) > 0.0001) {
        try {
          await waitFor('seeked', time)
        } catch (error) {
          stop.throwIfAborted()
          // Reset a stalled decoder once without discarding already encoded frames.
          await waitFor('loadeddata')
          await waitFor('seeked', time)
        }
      }
      const timestamp = Math.round((i * 1e6) / fps)
      const end = Math.round(Math.min(duration, (i + 1) / fps) * 1e6)
      paintLCD(canvas, p, accent(), en, new Date(base + timestamp / 1000), video, metrics?.())
      const frame = new VideoFrame(canvas, { timestamp, duration: Math.max(1, end - timestamp) })
      try {
        encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 })
      } finally {
        frame.close()
      }
      // Bound memory even if the decoder is much faster than the VP8 encoder.
      if (encoder.encodeQueueSize >= 2) await encoder.flush()
      progress(Math.min(99, Math.floor((100 * (i + 1)) / frames)))
    }
    await encoder.flush()
    stop.throwIfAborted()
    return track.finish()
  } finally {
    if (encoder.state !== 'closed') encoder.close()
    video.onerror = null
    video.removeAttribute('src')
    video.load()
    canvas.width = canvas.height = 0
  }
}
