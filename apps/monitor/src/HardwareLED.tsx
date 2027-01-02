import { useState } from 'react'
import { useLanguage } from '../../hub/src/locale/language'
import type { OutputState, OutputOptions } from '../../../packages/device-sdk/src'
export default function HardwareLED({
  status,
  name,
  brightness,
}: {
  status?: OutputState
  name?: string
  brightness: number
}) {
  const en = useLanguage() === 'en'
  const [error, fail] = useState(false)
  const [color, pick] = useState('#31cbff')
  const [o, set] = useState<OutputOptions>({
    source: 2,
    level: 100,
    rate: 24,
    custom: Array(88).fill(0x31cbff),
  })
  function change(p: Partial<OutputOptions>) {
    const v = { ...o, ...p }
    set(v)
    if (status?.active) void window.luma.output('led', 'configure', v).catch(() => fail(true))
  }
  async function toggle() {
    fail(false)
    try {
      await window.luma.output('led', status?.active ? 'stop' : 'start', o)
    } catch {
      fail(true)
    }
  }
  return (
    <div className="lab-panel physical-led" translate="no">
      <div className="hardware-line">
        <b>{name || 'Jungle Leopard · USB 8042'}</b>
        <span>
          {status?.ready
            ? '● LIVE · ' + status.frames
            : status?.active
              ? '…'
              : en
                ? 'Disconnected'
                : 'Chưa kết nối'}
        </span>
        <button className={status?.active ? 'lab-release' : 'lab-main'} data-usb="led" onClick={toggle}>
          {status?.active
            ? en
              ? 'Stop LEDs'
              : 'Dừng LED'
            : (en ? 'Send to LEDs' : 'Gửi lên LED') + ' · ' + brightness + '%'}
        </button>
      </div>
      <div className="hardware-line">
        <select aria-label="LED FPS" value={o.rate} onChange={(e) => change({ rate: +e.target.value })}>
          {[12, 18, 24].map((n) => (
            <option key={n} value={n}>
              {n} FPS
            </option>
          ))}
        </select>
        <label>
          {en ? 'Port 6 · 88 LEDs' : 'Cổng 6 · 88 LED'}{' '}
          <select value={o.source} onChange={(e) => change({ source: +e.target.value })}>
            {[0, 1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {en ? 'Mirror ' : 'Theo cổng '}
                {n + 1}
              </option>
            ))}
            <option value="5">{en ? 'Paint' : 'Tô màu'}</option>
          </select>
        </label>
      </div>
      <button className="effect-shortcut" onClick={() => window.luma.open('studio')}>
        {en ? 'Adjust brightness in Effects →' : 'Chỉnh độ sáng trong Hiệu ứng →'}
      </button>
      {o.source === 5 && (
        <>
          <div className="hardware-line">
            <input type="color" value={color} onChange={(e) => pick(e.target.value)} />
            <button onClick={() => change({ custom: Array(88).fill(parseInt(color.slice(1), 16)) })}>
              {en ? 'Fill port 6' : 'Tô cả cổng 6'}
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(22,1fr)', gap: 4 }}>
            {o.custom!.map((c, i) => (
              <button
                key={i}
                title={'LED ' + (i + 1)}
                style={{
                  background: '#' + c.toString(16).padStart(6, '0'),
                  minWidth: 0,
                  padding: 0,
                  height: 18,
                }}
                onClick={() =>
                  change({
                    custom: o.custom!.map((old, j) => (i === j ? parseInt(color.slice(1), 16) : old)),
                  })
                }
              />
            ))}
          </div>
        </>
      )}
      <small role="status">
        {status?.error ||
          (error
            ? 'USB unavailable'
            : en
              ? 'Close Jungle Leopard first. Sends live RGB from all five virtual ports plus port 6. Last colors may remain after stop.'
              : 'Thoát Jungle Leopard trước. Phát trực tiếp 5 cổng ảo và cổng 6. Màu cuối có thể giữ sau khi dừng.')}
      </small>
    </div>
  )
}
