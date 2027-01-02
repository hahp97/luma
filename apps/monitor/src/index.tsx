/** @jsxImportSource ../../hub/src/locale */
import { useLanguage } from '../../hub/src/locale/language'
import { useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Box,
  Cable,
  Check,
  ChevronRight,
  Cpu,
  FlaskConical,
  LockKeyhole,
  Pause,
  Play,
  Power,
  Radio,
  RotateCcw,
  ScrollText,
  ShieldCheck,
  Trash2,
  Unplug,
} from 'lucide-react'
import { Strip, send, type PanelProps } from '../../../packages/ui/src'
import { rates, type ManagerCommand, type Trace } from '../../../packages/device-sdk/src/manager'
import './monitor.css'
import HardwareLED from './HardwareLED'
import Rehearsal from './Rehearsal'
import { PacketLab } from './PacketLab'

const names = { simulation: 'Mô phỏng', standby: 'Chờ kết nối', exclusive: 'Độc quyền LED' }
const owners = { none: 'Trống', vendor: 'App hãng ảo', luma: 'Luma' }
const badges = { state: 'PHIÊN', layout: 'LAYOUT', rgb: 'RGB', warning: 'LƯU Ý', error: 'LỖI' }
const clock = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})
export default function Monitor({ s }: PanelProps) {
  const en = useLanguage() === 'en'
  const [report, reportTo] = useState<{ name: string; ok: boolean }[]>([])
  const [inspect, show] = useState(false)
  const [id, choose] = useState(0)
  const m = (id ? s.second : s.manager)!
  const active = m.mode === 'exclusive',
    blocked = m.owner === 'vendor',
    simulated = m.mode === 'simulation'
  const [frozen, freeze] = useState<Trace[] | null>(null)
  const [warning, notice] = useState('')
  const [errorsOnly, filter] = useState(false)
  const issue = m.lastIssue || warning
  function run(command: ManagerCommand) {
    notice('')
    void send({ ...command, hub: id }).catch(() =>
      notice('Lệnh không còn phù hợp với trạng thái hiện tại.'),
    )
  }
  const entries = (frozen ?? m.logs).filter(
    (l) => !errorsOnly || l.kind === 'warning' || l.kind === 'error',
  )
  const out = active && m.received ? m.received : s.frame
  const source = s.studio?.overlay
    ? 'Xem thử'
    : s.studio?.active
      ? 'Studio · ' + s.studio.config.name
      : s.animate
        ? 'Vòng màu'
        : 'RGB thủ công'
  const status = !m.online
    ? 'Đã rút hub'
    : m.waiting
      ? 'Chờ phản hồi'
      : blocked
        ? 'Cổng bận'
        : active
          ? 'Đang giữ cổng'
          : simulated
            ? 'Xem trước'
            : 'Sẵn sàng'
  const connection = active ? 'Nhả quyền' : simulated ? 'Chuyển sang chờ' : 'Nhận quyền LED'
  return (
    <section className="lab" aria-label={en ? 'Connections' : 'Kết nối'}>
      <HardwareLED status={s.outputs?.led} name={s.devices?.led} brightness={s.ledStart ?? 5} />
      <div className="lab-panel lcd-connection" translate="no">
        <div>
          <b>{s.devices?.lcd || 'Wonder Vision · USB'}</b>
          <small>
            {s.outputs?.lcd.active
              ? '● LIVE'
              : en
                ? 'Exit TRCC before starting LCD output.'
                : 'Thoát TRCC trước khi gửi hình lên LCD.'}
          </small>
        </div>
        <button onClick={() => window.luma.open('display')}>
          {en ? 'Open LCD' : 'Mở màn hình LCD'} <ChevronRight />
        </button>
      </div>
      <details open={location.hash === '#monitor'}>
        <summary>{en ? 'Advanced · Virtual hub diagnostics' : 'Nâng cao · Kiểm thử hub ảo'}</summary>
        <div className="lab-panel lab-head">
          <div className="lab-identity">
            {[s.manager!, s.second!].map((h, i) => (
              <button
                key={i}
                aria-pressed={id === i}
                title={'Hub ' + (i ? 'B' : 'A')}
                onClick={() => {
                  choose(i)
                  freeze(null)
                  notice('')
                }}
              >
                {' '}
                {i ? 'B' : 'A'} · {h.fps} FPS
              </button>
            ))}
            <div className="lab-logo">
              <Cpu />
            </div>
            <div>
              <h3>
                Leopard <span>· 8042</span>
              </h3>
              <small>Hồ sơ mô phỏng · 5 cổng · 280 LED</small>
            </div>
          </div>
          {inspect && <PacketLab id={id} close={() => show(false)} />}
          <div className="lab-link">
            <button onClick={() => show(true)}>Packet Lab</button>
            <span
              className={
                'lab-chip ' + (blocked || !m.online || m.waiting ? 'warning' : active ? 'good' : '')
              }
            >
              <i />
              {status}
            </span>
            <button
              className={active ? 'lab-release' : 'lab-main'}
              disabled={!m.online && !active && !simulated}
              onClick={() =>
                run({ op: 'manager', action: active ? 'release' : simulated ? 'standby' : 'claim' })
              }
            >
              {active ? <Unplug /> : simulated ? <ChevronRight /> : <LockKeyhole />}
              {connection}
            </button>
            {!simulated && (
              <button
                title="Về mô phỏng"
                aria-label="Về mô phỏng"
                onClick={() => run({ op: 'manager', action: 'reset' })}
              >
                <RotateCcw />
              </button>
            )}
          </div>
        </div>

        <Rehearsal key={id} />
        {issue && (
          <div role="status" className="lab-alert">
            <AlertTriangle />
            {issue}
          </div>
        )}
        <div className="lab-columns">
          <div className="lab-left">
            <div className="lab-panel lab-output">
              <div className="lab-heading">
                <h4>
                  <Activity />
                  {active ? 'Hub đã nhận' : 'Xem trước LED'}
                </h4>
                <button
                  className="lab-simple"
                  onClick={() =>
                    window.luma.open(
                      s.studio?.overlay ? 'designer' : s.studio?.active ? 'studio' : 'rgb',
                    )
                  }
                >
                  {source}
                  <ArrowUpRight />
                </button>
              </div>
              <div className="lab-stats">
                {[
                  [m.fps + ' / ' + m.rate, 'FPS gửi'],
                  [m.frames.toLocaleString('vi-VN'), 'Khung RGB'],
                  [(m.bytes / 1024).toFixed(1) + ' KiB', 'Đã nhận'],
                  [m.replaced, 'Thay thế'],
                ].map(([v, k]) => (
                  <div key={k}>
                    <strong>{v}</strong>
                    <small>{k}</small>
                  </div>
                ))}
              </div>
              <div className="lab-strips">
                {out.map((row, i) => (
                  <div key={i}>
                    <b>0{i + 1}</b>
                    <Strip row={row} />
                    <span>{row.length} LED</span>
                  </div>
                ))}
              </div>
              <div className="lab-rate">
                <span>Giới hạn FPS</span>
                <div>
                  {rates.map((value) => (
                    <button
                      key={value}
                      aria-pressed={m.rate === value}
                      onClick={() => run({ op: 'manager', action: 'rate', value })}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
              <small className="lab-hint">
                {!active
                  ? 'Chỉ xem trước màu trong Luma. Chưa truyền tới hub ảo.'
                  : m.fps === 0
                    ? 'Chỉ gửi khi màu thay đổi. Màu tĩnh giữ nguyên ở hub ảo.'
                    : 'Khung mới nhất được ưu tiên. Không phát dồn khung cũ.'}
              </small>
            </div>
            <div className="lab-panel lab-logs">
              <div className="lab-heading">
                <h4>
                  <ScrollText />
                  Nhật ký <span>· {m.errors} lỗi</span>
                </h4>
                <div className="lab-controls">
                  <button aria-pressed={errorsOnly} onClick={() => filter(!errorsOnly)}>
                    Cảnh báo
                  </button>
                  <button
                    title={frozen ? 'Tiếp tục nhật ký' : 'Dừng cuộn'}
                    onClick={() => freeze(frozen ? null : m.logs)}
                  >
                    {frozen ? <Play /> : <Pause />}
                  </button>
                  <button
                    title="Xóa nhật ký và đặt lại số lỗi"
                    onClick={() => {
                      freeze(null)
                      run({ op: 'manager', action: 'clear' })
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              </div>
              <div className="lab-scroll">
                {entries.length === 0 && <small>Chưa có sự kiện phù hợp.</small>}
                {entries.map((l) => (
                  <div className={'lab-entry ' + l.kind} key={l.id}>
                    <time>{clock.format(l.time)}</time>
                    <b>{badges[l.kind]}</b>
                    <div>
                      {l.text}
                      {l.bytes && <strong> · {l.bytes} B</strong>}
                      {l.sample && <code>{l.sample}</code>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="lab-right">
            <div className="lab-panel">
              <h4>
                <Radio />
                Phiên điều khiển
              </h4>
              <dl>
                <dt>Chế độ</dt>
                <dd>{names[m.mode]}</dd>
                <dt>Chủ cổng ảo</dt>
                <dd>{owners[m.owner]}</dd>
                <dt>Bố trí</dt>
                <dd>34 B</dd>
                <dt>Khung màu</dt>
                <dd>849 B</dd>
              </dl>
              <div className="lab-safe">
                <ShieldCheck />
                Chỉ LED · không gửi PWM
              </div>
              <small className="lab-hint">
                Nguồn PWM chưa xác minh. Mức quạt dưới đây chỉ dùng để mô phỏng.
              </small>
              <div className="lab-pwm" title="10 kênh PWM ảo">
                {s.duties.map((v, i) => (
                  <span key={i} title={'PWM ' + (i + 1)}>
                    {v === null ? '—' : v + '%'}
                  </span>
                ))}
              </div>
            </div>
            <div className="lab-panel lab-tests">
              <h4>
                <FlaskConical />
                Thử xung đột
              </h4>
              <button
                onClick={async () =>
                  reportTo(
                    await window.luma
                      .preflight()
                      .catch(() => [{ name: 'Không thể chạy kiểm tra', ok: false }]),
                  )
                }
              >
                <ShieldCheck />
                Kiểm tra giao thức
              </button>
              {report.length > 0 && (
                <div className="offline-results" style={{ fontSize: 11, lineHeight: 1.7 }}>
                  {report.map((r) => (
                    <div key={r.name} style={{ color: r.ok ? '#70e7c4' : '#ff859b' }}>
                      {r.ok ? '✓' : '✕'} {r.name}
                    </div>
                  ))}
                  Chỉ mô phỏng · Chưa xác minh hub thật
                  <button onClick={() => reportTo([])}>Thu gọn</button>
                </div>
              )}
              <button
                onClick={() => run({ op: 'manager', action: 'vendor', value: !blocked })}
                disabled={!m.online}
              >
                <Power />
                {blocked ? 'Thoát app hãng ảo' : 'Mở app hãng ảo'}
                {blocked && <Check />}
              </button>
              <button onClick={() => run({ op: 'manager', action: 'plug', value: !m.online })}>
                <Cable />
                {m.online ? 'Rút hub ảo' : 'Cắm lại hub ảo'}
              </button>
              <div className="lab-faults">
                {(['timeout', 'corrupt', 'crash'] as const).map((value, i) => (
                  <button
                    key={value}
                    disabled={!active || m.waiting}
                    onClick={() => run({ op: 'manager', action: 'fail', value })}
                  >
                    {['Timeout', 'Sai gói', 'Luma lỗi'][i]}
                  </button>
                ))}
              </div>
              <small className="lab-hint">
                {active
                  ? 'Mỗi lỗi sẽ dừng truyền và nhả quyền. Đóng Monitor cũng kết thúc phiên.'
                  : blocked
                    ? 'Thoát app hãng ảo trước khi nhận quyền. Luma không tự giành cổng.'
                    : 'Nhận quyền để thử lỗi truyền. Sau lỗi, bạn cần kết nối lại thủ công.'}
              </small>
            </div>
            <div className="lab-panel link-test">
              <h4>Đường truyền · Hub {id ? 'B' : 'A'}</h4>
              <label>
                Độ trễ
                <select
                  value={m.delay}
                  onChange={(e) => run({ op: 'manager', action: 'delay', value: +e.target.value })}
                >
                  {[0, 20, 50, 100, 200].map((v) => (
                    <option key={v} value={v}>
                      {v} ms
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Băng thông
                <select
                  value={m.bandwidth}
                  onChange={(e) => run({ op: 'manager', action: 'bandwidth', value: +e.target.value })}
                >
                  {[0, 8, 16, 32, 64].map((v) => (
                    <option key={v} value={v}>
                      {v ? v + ' KiB/s' : 'Không giới hạn'}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="lab-note">
              <Box />
              Chỉ trong bộ nhớ · không dùng COM hay USB
            </div>
          </div>
        </div>
      </details>
    </section>
  )
}
