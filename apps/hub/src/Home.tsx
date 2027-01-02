import { memo, useEffect, useRef, useState } from 'react'
import { ArrowRight, Cpu, Gpu, Fan, Monitor, PlugZap, Info } from 'lucide-react'
import type { Snapshot, OutputState } from '../../../packages/device-sdk/src'
import { hex } from '../../../packages/ui/src'
import { useLanguage } from './locale/language'
import Brand from './Brand'
import './kanali.css'

type Tab = 'lighting' | 'builder' | 'studio' | 'lcd' | 'output' | 'settings' | 'signals' | 'rgb'

// Share the static geometry between all rotors. Only the LED bands change each frame.
const Rotor = memo(function Rotor({ id }: { id: number }) {
  const blade = 'luma-blade-' + id
  return (
    <svg viewBox="-65 -65 130 130" className="lh-rotor">
      <defs>
        <linearGradient id={blade} x2="1" y2="0.55">
          <stop stopColor="#15171c" />
          <stop offset=".58" stopColor="#2b3038" />
          <stop offset=".94" stopColor="#454c58" />
          <stop offset="1" stopColor="#252830" />
        </linearGradient>
      </defs>
      {Array.from({ length: 9 }, (_, i) => (
        <path
          key={i}
          transform={'rotate(' + (40 * i + id * 9) + ')'}
          d="M-10,-9 Q-34,-25 -23,-49 Q-7,-58 10,-53 Q-7,-33 8,-11 Z"
          fill={'url(#' + blade + ')'}
          stroke="#555b64"
          strokeWidth=".34"
        />
      ))}
      <circle r="18" fill="#0b0e13" stroke="#50555c" strokeWidth=".8" />
      <circle r="16" fill={'url(#' + blade + ')'} />
      {[-57, 57].flatMap((x) =>
        [-57, 57].map((y) => (
          <circle key={x + ',' + y} cx={x} cy={y} r="3.3" fill="#08090a" stroke="#4c535c" />
        )),
      )}
    </svg>
  )
})

function Fans({ row }: { row: number[] }) {
  return (
    <span className="lh-fans" aria-hidden>
      {[0, 1, 2].map((id) => {
        const strip = row.slice(20 * id, 20 * id + 20)
        const colors = strip.length ? [...strip, strip[0]].map(hex).join(',') : '#191c20,#191c20'
        return (
          <span className="lh-fan" key={id}>
            <span className="lh-band" style={{ backgroundImage: 'conic-gradient(' + colors + ')' }} />
            <Rotor id={id} />
            <span className="lh-emblem">
              <Brand />
            </span>
          </span>
        )
      })}
    </span>
  )
}

const Wallpaper = memo(function Wallpaper() {
  return (
    <svg viewBox="0 0 400 180" preserveAspectRatio="none">
      <defs>
        <linearGradient id="lh-wave" x2="1" y2="0.8">
          <stop stopColor="#a1c4ff" />
          <stop offset=".37" stopColor="#6f69fd" />
          <stop offset=".68" stopColor="#bdfffc" />
          <stop offset="1" stopColor="#ac7cfc" />
        </linearGradient>
      </defs>
      <g stroke="url(#lh-wave)" strokeWidth="1.2" fill="none">
        {Array.from({ length: 52 }, (_, i) => (
          <path
            key={i}
            opacity={0.19 + i * 0.015}
            d={`M ${120 + i * 3} -15 C ${385 + i * 3} ${80 - i * 5} ${118 + i * 2} ${193 - i * 4} 440 ${215 - i * 2}`}
          />
        ))}
      </g>
    </svg>
  )
})

const Display = memo(function Display({ en }: { en: boolean }) {
  const [now, set] = useState(() => new Date())
  const preview = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const screen = preview.current!
    const ctx = screen.getContext('2d')!
    function mirror() {
      const source = document.querySelector<HTMLCanvasElement>('.lcd-stage canvas')
      screen.hidden = !source
      if (!source) return
      const scale = Math.min(screen.width / source.width, screen.height / source.height)
      const w = source.width * scale,
        h = source.height * scale
      ctx.fillStyle = '#090a0e'
      ctx.fillRect(0, 0, screen.width, screen.height)
      ctx.drawImage(source, (screen.width - w) / 2, (screen.height - h) / 2, w, h)
    }
    mirror()
    const timer = window.setInterval(mirror, 200)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    const timer = window.setInterval(() => set(new Date()), 10000)
    return () => clearInterval(timer)
  }, [])
  return (
    <span className="lh-display" aria-hidden>
      <span className="lh-screen">
        <Wallpaper />
        <strong>{now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</strong>
        <span>
          {now.toLocaleDateString(en ? 'en-US' : 'vi-VN', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          })}
        </span>
        <canvas width={600} height={270} ref={preview} hidden />
      </span>
    </span>
  )
})

type Reading = number | null | undefined
const value = (n: Reading) => (n != null && Number.isFinite(n) ? Math.round(n) : '—')
type SensorState = NonNullable<Snapshot['metrics']>['cpuReader']
function sensorNote(state: SensorState, en: boolean) {
  const t = (vi: string, english: string) => (en ? english : vi)
  switch (state) {
    case 'ready':
      return t(
        'Luma đang đọc nhiệt độ CPU trực tiếp. Bạn có thể đóng cả hai ứng dụng hãng.',
        'Luma is reading CPU package temperature directly. Both vendor apps can stay closed.',
      )
    case 'missing':
      return t(
        'Để Luma tự đọc CPU, hãy cài PawnIO bản chính thức có chữ ký. Luma sẽ kiểm tra lại trong 15 giây.',
        'Install the official signed PawnIO driver for standalone CPU temperature. Luma checks again within 15 seconds.',
      )
    case 'setup':
      return t(
        'Chạy bộ cài Luma .msi để thêm dịch vụ đo nhiệt độ CPU.',
        'Run the Luma MSI installer to add the CPU temperature service.',
      )
    case 'denied':
      return t(
        'Dịch vụ Luma CPU chưa khởi động được. Hãy chạy Repair từ bộ cài Luma.',
        'The Luma CPU service could not start. Use Repair in the Luma installer.',
      )
    case 'unsupported':
      return t(
        'Bộ đọc tích hợp hiện hỗ trợ CPU Intel. Luma sẽ tìm nguồn cảm biến có sẵn.',
        'The built-in reader currently supports Intel CPUs. Luma checks for other available sensors.',
      )
    case 'unavailable':
      return t(
        'Chưa có số đo CPU hợp lệ. Kiểm tra PawnIO bản chính thức và khởi động lại nếu bộ cài yêu cầu.',
        'No valid package reading. Check the official PawnIO installation and restart if its installer requests it.',
      )
    case 'offline':
      return t(
        'Dịch vụ CPU chưa phản hồi. Luma sẽ tự thử lại.',
        'The CPU reader is unavailable. Luma will retry automatically.',
      )
    default:
      return t('Luma đang kiểm tra các nguồn cảm biến.', 'Checking sensor sources.')
  }
}
function SensorHelp({ en, source, reader }: { en: boolean; source?: string; reader?: SensorState }) {
  const [linkError, setLinkError] = useState(false)
  return (
    <>
      <button
        popoverTarget="lh-cpu-help"
        aria-label={en ? 'How to read CPU temperature' : 'Cách đọc nhiệt độ CPU'}
        className="lh-help"
      >
        <Info />
      </button>
      <div popover="auto" id="lh-cpu-help">
        <strong>{en ? 'CPU temperature' : 'Nhiệt độ CPU'}</strong>
        <p data-source={source}>
          {source
            ? (en ? 'Reading from ' : 'Đang đọc từ ') +
              source +
              (['TRCC', 'Jungle Leopard'].includes(source) ? ' · HWiNFO' : '')
            : en
              ? 'No sensor reporting yet.'
              : 'Chưa có dữ liệu cảm biến.'}
        </p>
        <p data-cpu-reader={reader}>{sensorNote(reader, en)}</p>
        {(reader === 'missing' || reader === 'unavailable') && (
          <button
            className="pawn-info"
            onClick={() => void window.luma.pawnInfo().catch(() => setLinkError(true))}
          >
            {en ? 'Visit PawnIO website ↗' : 'Mở trang PawnIO ↗'}
          </button>
        )}
        {linkError && <p>https://pawnio.eu/</p>}
        <button popoverTarget="lh-cpu-help" popoverTargetAction="hide">
          {en ? 'Close' : 'Đóng'}
        </button>
      </div>
    </>
  )
}

function Processor({
  name,
  gpu,
  temperature,
  source,
  reader,
  clock,
  load,
}: {
  name?: string
  gpu?: boolean
  temperature: Reading
  source?: string
  reader?: SensorState
  clock: Reading
  load: Reading
}) {
  const en = useLanguage() === 'en',
    Icon = gpu ? Gpu : Cpu
  const readings = [
    [en ? 'Temperature' : 'Nhiệt độ', value(temperature), '°C'],
    [en ? 'Clock' : 'Xung nhịp', value(clock), 'MHz'],
    [en ? 'Usage' : 'Mức tải', value(load), '%'],
  ]
  return (
    <article className="lh-chip">
      <div className="lh-processor">
        <Icon />
        <b>{gpu ? 'GPU' : 'CPU'}</b>
        <span title={name}>{name || (en ? 'Not detected' : 'Chưa nhận diện')}</span>
      </div>
      <dl>
        {readings.map(([label, reading, unit], i) => (
          <div key={label}>
            <dt>
              {label}
              {i === 0 && !gpu && <SensorHelp en={en} source={source} reader={reader} />}
            </dt>
            <dd>
              {reading}
              <small>{unit}</small>
            </dd>
          </div>
        ))}
      </dl>
      <div className="lh-meter" aria-hidden>
        <div style={{ width: Math.max(0, Math.min(100, load ?? 0)) + '%' }} />
      </div>
    </article>
  )
}

function OutputBadge({ state }: { state?: OutputState }) {
  const en = useLanguage() === 'en'
  const live = state?.active && state.ready
  return (
    <span className={'lh-status' + (live ? ' live' : state?.error ? ' fault' : '')}>
      {state?.error
        ? en
          ? 'Check USB'
          : 'Kiểm tra USB'
        : live
          ? en
            ? 'Streaming'
            : 'Đang phát'
          : state?.active
            ? en
              ? 'Starting'
              : 'Đang mở'
            : en
              ? 'Preview'
              : 'Xem trước'}
    </span>
  )
}

export default function Home({ s, go }: { s: Snapshot; go: (tab: Tab) => void }) {
  const en = useLanguage() === 'en'
  const { metrics, devices } = s
  return (
    <div className="luma-home">
      <div className="lh-wrap">
        <div className="lh-top">
          <h1>{en ? 'Overview' : 'Tổng quan'}</h1>
          <button onClick={() => go('output')}>
            <PlugZap />
            {en ? 'Connections' : 'Kết nối USB'}
          </button>
        </div>
        <div className="lh-row lh-devices">
          <button className="lh-device" onClick={() => go('lighting')}>
            <span className="lh-head">
              <Fan />
              {en ? 'Lighting' : 'Ánh sáng LED'}
              <OutputBadge state={s.outputs?.led} />
            </span>
            <span className="lh-art">
              <Fans row={s.frame[0] || []} />
            </span>
            <span className="lh-open">
              <b>{devices?.led || (en ? 'Virtual ARGB hub' : 'Hub ARGB ảo')}</b>
              <ArrowRight />
            </span>
          </button>
          <button className="lh-device" onClick={() => go('lcd')}>
            <span className="lh-head">
              <Monitor />
              {en ? 'LCD display' : 'Màn hình LCD'}
              <OutputBadge state={s.outputs?.lcd} />
            </span>
            <span className="lh-art">
              <Display en={en} />
            </span>
            <span className="lh-open">
              <b>{devices?.lcd || (en ? 'Virtual display' : 'Màn hình ảo')}</b>
              <ArrowRight />
            </span>
          </button>
        </div>
        <h2>{en ? 'System monitor' : 'Giám sát hệ thống'}</h2>
        <div className="lh-row">
          <Processor
            name={devices?.cpu}
            temperature={metrics?.cpuTemp}
            source={metrics?.cpuSource}
            reader={metrics?.cpuReader}
            clock={metrics?.cpuMHz}
            load={metrics?.cpu}
          />
          <Processor
            gpu
            name={devices?.gpu}
            temperature={metrics?.gpuTemp}
            clock={metrics?.gpuMHz}
            load={metrics?.gpu}
          />
        </div>
      </div>
    </div>
  )
}
