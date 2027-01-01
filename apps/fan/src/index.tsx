/** @jsxImportSource ../../hub/src/locale */
import { send, type PanelProps } from '../../../packages/ui/src'
import { modes } from '../../../packages/device-sdk/src'
const labels = { independent: 'PWM độc lập', shared: 'PWM chung', first: 'Chỉ cổng 1' }
export default function Fan({ s }: PanelProps) {
  return (
    <>
      <div className="tabs">
        {modes.map((value) => (
          <button
            key={value}
            className={s.mode === value ? 'active' : ''}
            onClick={() => send({ op: 'mode', value })}
          >
            {labels[value]}
          </button>
        ))}
      </div>
      <section>
        <h3>Mức PWM giả lập</h3>
        <p>
          {s.mode === 'independent'
            ? 'Mỗi cổng có một tín hiệu riêng.'
            : s.mode === 'shared'
              ? 'Cổng 1 thay đổi cả nhóm vì dùng chung một tín hiệu.'
              : 'Các cổng 2–10 nằm ngoài quyền điều khiển của ứng dụng.'}
        </p>
        <div className="fans">
          {s.duties.map((v, port) => (
            <label key={port} className="row">
              FAN {String(port + 1).padStart(2, '0')}
              <input
                type="range"
                disabled={port !== 0 && s.mode !== 'independent'}
                min={0}
                max={100}
                value={v ?? 0}
                onChange={(e) => send({ op: 'speed', port, value: e.target.valueAsNumber })}
              />
              <b>{v === null ? '—' : v + '%'}</b>
            </label>
          ))}
        </div>
      </section>
      <p>PWM là mức điều khiển. Tốc độ quay thực tế còn tùy từng quạt.</p>
    </>
  )
}
