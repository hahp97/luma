import { useEffect, useRef, useState, type RefObject } from 'react'
import { useLanguage } from '../../hub/src/locale/language'
import type { OutputState } from '../../../packages/device-sdk/src'
export default function HardwareLCD({
  canvas,
  status,
}: {
  canvas: RefObject<HTMLCanvasElement | null>
  status?: OutputState
}) {
  const en = useLanguage() === 'en'
  const [error, fail] = useState(false)
  const [mine, set] = useState(false)
  const owns = useRef(false)
  const [fps, rate] = useState(24)
  const [flip, rotate] = useState(true)
  useEffect(
    () => () => {
      if (owns.current) void window.luma.output('lcd', 'stop')
    },
    [],
  )
  useEffect(() => {
    if (!status?.active) {
      owns.current = false
      set(false)
    }
    if (!mine || !status?.ready) return

    const worker = new Worker(new URL('./jpegWorker.ts', import.meta.url), { type: 'module' })
    let busy = false,
      live = true,
      next = 0
    function failed() {
      if (live) {
        fail(true)
        void window.luma.output('lcd', 'stop')
      }
    }
    worker.onerror = failed
    worker.onmessage = async (e) => {
      if (!live) return
      try {
        if (!e.data) throw Error()
        await window.luma.screen(e.data)
      } catch {
        failed()
      } finally {
        busy = false
      }
    }
    async function pump() {
      if (!canvas.current || busy || !live || performance.now() < next) return
      next = performance.now() + 1000 / fps - 2
      busy = true
      try {
        const source = await createImageBitmap(canvas.current)
        if (!live) {
          source.close()
          return
        }
        worker.postMessage({ source, flip }, [source])
      } catch {
        failed()
      }
    }
    const timer = setInterval(pump, 5)
    void pump()
    return () => {
      live = false
      clearInterval(timer)
      worker.terminate()
    }
  }, [mine, status?.ready, status?.active, flip, fps, canvas])
  async function toggle() {
    fail(false)
    try {
      if (status?.active) {
        await window.luma.output('lcd', 'stop')
        return
      }
      await window.luma.output('lcd', 'start')
      owns.current = true
      set(true)
    } catch {
      fail(true)
    }
  }
  return (
    <div className="hardware-lcd">
      <div className="lcd-line" style={{ flexWrap: 'wrap' }}>
        <button data-usb="lcd" onClick={toggle} aria-pressed={!!status?.active}>
          {status?.active ? (en ? 'Stop LCD' : 'Dừng LCD') : en ? 'Send to LCD' : 'Gửi lên LCD'}
        </button>
        <b>Wonder Vision · USB</b>
        <select
          disabled={status?.active && !mine}
          aria-label="LCD FPS"
          value={fps}
          onChange={(e) => rate(+e.target.value)}
        >
          {[6, 12, 18, 24].map((n) => (
            <option key={n} value={n}>
              {n} FPS
            </option>
          ))}
        </select>
        <label>
          <input
            disabled={status?.active && !mine}
            type="checkbox"
            checked={flip}
            onChange={(e) => rotate(e.target.checked)}
          />
          180°
        </label>
      </div>
      <small role="status">
        {status?.error ||
          (error
            ? en
              ? 'USB unavailable'
              : 'USB không khả dụng'
            : status?.active
              ? '● USB · 1600 × 720 · ' + status.frames + (en ? ' frames' : ' khung')
              : en
                ? 'Exit TRCC first. You can switch tabs during playback.'
                : 'Thoát TRCC trước. Bạn có thể chuyển tab khi đang phát.')}
      </small>
    </div>
  )
}
