/** @jsxImportSource ./locale */
import { LanguageSwitch, useLanguage } from './locale/language'
import { createRoot } from 'react-dom/client'
import { lazy, Suspense } from 'react'
import {
  Activity,
  ArrowUpRight,
  Box,
  Clapperboard,
  Fan,
  LayoutGrid,
  Monitor,
  Palette,
  Orbit,
} from 'lucide-react'
import { modules, titles, type AppId } from '../../../packages/device-sdk/src'
import { hex, useDevice, type PanelProps } from '../../../packages/ui/src'
import { version } from '../../../package.json'
import './style.css'

const icons = {
  designer: Orbit,
  hub: LayoutGrid,
  rgb: Palette,
  display: Monitor,
  monitor: Activity,
  fan: Fan,
  studio: Clapperboard,
}
const panels = {
  designer: lazy(() => import('./editor')),
  rgb: lazy(() => import('../../rgb/src')),
  display: lazy(() => import('../../display/src')),
  monitor: lazy(() => import('../../monitor/src')),
  fan: lazy(() => import('../../fan/src')),
}
const pages = modules.filter((id) => id !== 'hub')
const descriptions = {
  designer: 'Tạo mẫu quạt và bố trí LED',
  rgb: 'Tô màu từng bóng',
  display: 'Thiết kế màn hình LCD ảo',
  monitor: 'Quyền điều khiển, FPS và nhật ký hub ảo',
  fan: 'Thử các chế độ PWM',
  studio: 'Phối lớp và hiệu ứng LED',
}
const hash = location.hash.slice(1) as AppId
const id = modules.includes(hash) ? hash : 'hub'
document.title = 'Luma v' + version + ' · ' + titles[id]

function Hub({ s }: PanelProps) {
  return (
    <>
      <section className="hero">
        <div>
          <div className="tag">VIRTUAL 01</div>
          <h2>ARGB Controller</h2>
          <p>5 cổng LED · 280 bóng · 10 đầu quạt</p>
          <button className="active" onClick={() => window.luma.open('rgb')}>
            Mở RGB <ArrowUpRight size={17} />
          </button>
        </div>
        <div className="rings">
          {[0, 1, 2].map((n) => (
            <svg viewBox="0 0 130 130" key={n}>
              <circle cx="65" cy="65" r="61" stroke="#333746" fill="#10131e" />
              {s.frame[0].slice(n * 20, n * 20 + 20).map((c, i) => (
                <circle
                  key={i}
                  cx="65"
                  cy="16"
                  r="5.4"
                  fill={hex(c)}
                  transform={'rotate(' + i * 18 + ' 65 65)'}
                />
              ))}
              <circle cx="65" cy="65" r="30" fill="#202535" />
              <text x="65" y="70" textAnchor="middle" fill="#b7c5dd" fontSize="13">
                0{n + 1}
              </text>
            </svg>
          ))}
        </div>
      </section>
      <h3>Ứng dụng</h3>
      <div className="cards">
        {pages.map((p) => {
          const Icon = icons[p]
          return (
            <button key={p} onClick={() => window.luma.open(p)}>
              <Icon size={24} />
              <span>
                {titles[p]}
                <small>{descriptions[p]}</small>
              </span>
              <ArrowUpRight size={16} />
            </button>
          )
        })}
      </div>
    </>
  )
}
function App() {
  useLanguage()
  const s = useDevice()
  if (id === 'designer' || id === 'studio') return null
  const live = [s?.outputs?.led.active ? 'LED' : '', s?.outputs?.lcd.active ? 'LCD' : '']
    .filter(Boolean)
    .join(' + ')
  const Panel = id === 'hub' ? Hub : panels[id]
  if (!s) return <p>Đang tải mô phỏng…</p>
  return (
    <div className="shell" data-app={id}>
      <aside>
        <h2>
          <Orbit size={30} />
          Luma
        </h2>
        {modules.map((page) => {
          const Icon = icons[page]
          return (
            <button
              key={page}
              className={page === id ? 'current' : ''}
              onClick={() => window.luma.open(page)}
            >
              <Icon size={19} />
              {titles[page]}
              {page !== id ? <ArrowUpRight size={14} /> : null}
            </button>
          )
        })}
        <LanguageSwitch />
        <small>
          v{version} · {live ? 'USB' : 'Preview'}
        </small>
      </aside>
      <main>
        <header>
          <h1>{id === 'hub' ? 'Tổng quan' : id === 'monitor' ? 'Hub · USB' : titles[id]}</h1>
          <span className="tag">
            <Box size={15} /> {id === 'fan' ? 'Thiết bị ảo' : live ? 'USB · ' + live : 'Preview'}
          </span>
        </header>
        <Suspense fallback={<p>Đang tải…</p>}>
          <Panel s={s} />
        </Suspense>
        <footer>{id === 'fan' ? 'PWM · Simulation' : live ? 'USB · ' + live : 'Preview'}</footer>
      </main>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(
  id === 'designer' || id === 'studio' ? (
    <Suspense fallback={null}>
      <panels.designer standalone={id === 'studio'} />
    </Suspense>
  ) : (
    <App />
  ),
)
