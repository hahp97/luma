/** @jsxImportSource ../../hub/src/locale */
import {useLanguage} from '../../hub/src/locale/language'
import { memo, useEffect, useState, useRef } from 'react'
import { Star, X, Pause, Play, Search } from 'lucide-react'
import { presets, type StudioConfig } from '../../../packages/device-sdk/src/studio'
import { hex } from '../../../packages/ui/src'
import './collection.css'

const color = (s: Uint32Array, j: number, i: number) => hex(s[(j % 480) * 24 + i])
function draw(c: CanvasRenderingContext2D, s: Uint32Array, j: number, cable = false, relay = false) {
  c.save()
  c.translate(184, 184)
  c.clearRect(-184, -184, 368, 368)
  if (relay) {
    c.lineCap = 'round'
    for (let i = 0; i < 24; i++) {
      c.strokeStyle = c.shadowColor = color(s, j, i)
      c.shadowBlur = 14
      c.lineWidth = 12
      c.beginPath()
      if (i < 12) {
        const a = (i * Math.PI) / 6
        c.arc(-80, 0, 68, a + 0.1, a + 0.42)
      } else {
        const x = 12 + (i - 12) * 13
        for (const y of [-23, 0, 23]) {
          c.moveTo(x, y + 30 * Math.cos(x / 50))
          c.lineTo(x + 6, y + 30 * Math.cos((x + 6) / 50))
        }
      }
      c.stroke()
    }
    c.restore()
    return
  }
  if (cable) {
    for (let lane = 0; lane < 5; lane++)
      for (let i = 0; i < 24; i++) {
        c.fillStyle = c.shadowColor = color(s, j, (i + 3 * lane) % 24)
        c.shadowBlur = 14
        c.fillRect(i * 14 - 168, lane * 20 - 34 - 48 * Math.sin((Math.PI * i) / 23), 14, 15)
      }
    c.restore()
    return
  }
  c.beginPath()
  c.roundRect(-159, -159, 318, 318, 41)
  c.fillStyle = '#151721'
  c.fill()
  c.lineWidth = 2
  c.strokeStyle = '#2d2f3b'
  c.stroke()
  for (const x of [-133, 133])
    for (const y of [-133, 133]) {
      c.beginPath()
      c.arc(x, y, 10, 0, Math.PI * 2)
      c.fillStyle = '#08090e'
      c.fill()
      c.stroke()
    }
  for (let k = 0; k < 9; k++) {
    c.rotate((2 * Math.PI) / 9)
    c.beginPath()
    c.moveTo(3, -25)
    c.bezierCurveTo(35, -88, 76, -90, 78, -83)
    c.quadraticCurveTo(47, -115, -4, -119)
    c.quadraticCurveTo(14, -90, -24, -28)
    c.fillStyle = '#262936'
    c.fill()
  }
  c.beginPath()
  c.arc(0, 0, 44, 0, Math.PI * 2)
  c.fillStyle = '#10121c'
  c.fill()
  c.stroke()
  c.lineWidth = 5
  c.strokeStyle = '#a49cbb'
  for (const x of [-14, 0, 14]) {
    c.beginPath()
    c.moveTo(x - 8, 13)
    c.lineTo(x + 8, -13)
    c.stroke()
  }
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12 - Math.PI / 2
    c.beginPath()
    c.arc(0, 0, 132, a - 0.121, a + 0.121)
    c.strokeStyle = c.shadowColor = color(s, j, i)
    c.shadowBlur = 22
    c.lineWidth = 17
    c.stroke()
    c.shadowBlur = 0
    c.stroke()
  }
  c.restore()
}

const samples = new Map<number, Promise<Uint32Array>>()
function sample(id: number) {
  if (!samples.has(id))
    samples.set(
      id,
      window.luma.sample(id).catch((e) => {
        samples.delete(id)
        throw e
      }),
    )
  return samples.get(id)!
}
const Art = memo(function Art({ id }: { id: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      c = canvas.getContext('2d')!
    let timer = 0,
      alive = true,
      visible = false,
      hover = false,
      frames: Uint32Array | undefined
    function paint() {
      if (!alive || !visible || !frames) return
      const t = hover ? Math.floor(performance.now() * 0.12) : 12
      const image = c.createImageData(156, 24)
      for (let x = 0; x < 156; x++)
        for (let y = 0; y < 24; y++) {
          const rgb = frames[((Math.floor(x * 1.44) + t) % 480) * 24 + y],
            p = (y * 156 + x) * 4
          image.data[p] = rgb >> 16
          image.data[p + 1] = (rgb >> 8) & 255
          image.data[p + 2] = rgb & 255
          image.data[p + 3] = 255
        }
      c.putImageData(image, 0, 0)
    }
    function update() {
      window.clearInterval(timer)
      paint()
      if (visible && hover) timer = window.setInterval(paint, 80)
    }
    const enter = () => {
        hover = true
        update()
      },
      leave = () => {
        hover = false
        update()
      }
    const parent = canvas.parentElement!
    parent.addEventListener('mouseenter', enter)
    parent.addEventListener('mouseleave', leave)
    const observer = new IntersectionObserver(([entry]) => {
      if (!alive) return
      visible = entry.isIntersecting
      if (visible && !frames)
        void sample(id)
          .then((s) => {
            frames = s
            paint()
          })
          .catch(() => {})
      update()
    })
    observer.observe(canvas)
    return () => {
      alive = false
      observer.disconnect()
      clearInterval(timer)
      parent.removeEventListener('mouseenter', enter)
      parent.removeEventListener('mouseleave', leave)
    }
  }, [id])
  return <canvas ref={ref} width={156} height={24} />
})

function Compare({ id, rate, playing }: { id: number; rate: number; playing: boolean }) {
  const ref = useRef<HTMLDivElement>(null),
    time = useRef(0.25)
  const [failed, error] = useState(false)
  useEffect(() => {
    let alive = true,
      frame = 0
    error(false)
    const contexts = Array.from(ref.current!.querySelectorAll('canvas'), (c) => c.getContext('2d')!)
    void sample(id)
      .then((s) => {
        if (!alive) return
        let last = performance.now()
        const previous = [-1, -1]
        function tick(now: number) {
          if (playing) time.current = (time.current + Math.max(0, now - last) / 1000) % 4
          last = now
          contexts.forEach((c, i) => {
            const f = i ? rate : 24,
              j = Math.floor(time.current * f) * (120 / f)
            if (previous[i] !== j) {
              draw(
                c,
                s,
                j,
                presets[id].layers.some((l) => l.target === 'cables'),
                presets[id].layers.some((l) => l.path === 'relay'),
              )
              previous[i] = j
            }
          })
          if (playing) frame = requestAnimationFrame(tick)
        }
        tick(last)
      })
      .catch(() => {
        if (alive) error(true)
      })
    return () => {
      alive = false
      cancelAnimationFrame(frame)
    }
  }, [id, rate, playing])
  return (
    <div ref={ref} className="fc-preview">
      <div>
        <canvas width={368} height={368} />
        <strong>24 FPS · Luma</strong>
      </div>
      <div>
        <canvas width={368} height={368} />
        <strong>{rate} FPS · So sánh</strong>
      </div>
      {failed && <span role="alert">Không tải được bản xem thử.</span>}
    </div>
  )
}
const starKey = 'luma.favorites.1'
function favorites(): string[] {
  try {
    const a = JSON.parse(localStorage.getItem(starKey) ?? '[]')
    if (Array.isArray(a)) return a.filter((n) => presets.some((p) => p.name === n))
  } catch {}
  return []
}
const filters = ['Fans', 'Cables', 'Relay', 'Tất cả', '★', '1D', '2D', 'Strips', 'Ambience']
function dimension(p: StudioConfig) {
  return p.layers.some((l) =>
    ['wave', 'rainbow', 'aurora', 'ambient', 'audio', 'fire', 'ripple'].includes(l.effect),
  )
    ? '2D'
    : '1D'
}
export const Collection = memo(function Collection({
  close,
  apply,
}: {
  close: () => void
  apply: (p: StudioConfig) => void
}) {
  useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const [selected, choose] = useState(13),
    [playing, play] = useState(true),
    [rate, setRate] = useState(60)
  const [tab, filter] = useState('Fans'),
    [query, search] = useState(''),
    [stars, setStars] = useState(favorites)
  const [issue, setIssue] = useState('')
  const current = presets[selected]
  useEffect(() => {
    const d = dialog.current!
    const sync = () => setStars(favorites())
    window.addEventListener('storage', sync)
    d.showModal()
    return () => {
      window.removeEventListener('storage', sync)
      d.close()
    }
  }, [])
  function toggle(name: string) {
    const arr = favorites(),
      next = arr.includes(name) ? arr.filter((n) => n !== name) : [...arr, name]
    try {
      localStorage.setItem(starKey, JSON.stringify(next))
      setStars(next)
      setIssue('')
    } catch {
      setIssue('Không lưu được mục yêu thích.')
    }
  }
  const items = presets
    .map((p, i) => ({ p, i }))
    .filter(({ p, i }) => {
      const tags = ['Tất cả', dimension(p)]
      if (i >= 12 && i < 37) tags.push('Fans')
      if (p.layers.some((l) => l.target === 'cables')) tags.push('Cables')
      if (p.layers.some((l) => l.path === 'relay')) tags.push('Relay')
      if (stars.includes(p.name)) tags.push('★')
      if (p.layers.some((l) => l.path === 'global')) tags.push('Strips')
      if (
        p.layers.some((l) =>
          ['ambient', 'aurora', 'fire', 'breathing', 'wave', 'sparkle'].includes(l.effect),
        )
      )
        tags.push('Ambience')
      return tags.includes(tab) && p.name.toLowerCase().includes(query.trim().toLowerCase())
    })
  return (
    <dialog className="fc" ref={dialog} aria-label="Fan Collection" onCancel={close}>
      <div className="fc-row">
        <b>
          <i>///</i> Luma
        </b>
        <span>Fan Collection</span>
        <button className="fc-end" title="Đóng bộ sưu tập" onClick={close}>
          <X />
        </button>
      </div>
      <Compare id={selected} rate={rate} playing={playing} />
      <div className="fc-row">
        <strong>{current.name}</strong>
        <span>
          {current.layers.some((l) => l.path === 'relay')
            ? 'Quạt → Dây · 24 LED'
            : current.layers.some((l) => l.target === 'cables')
              ? '5 dải × 24 LED'
              : '24 LED / quạt'}
        </span>
        <select
          className="fc-end"
          aria-label="FPS so sánh"
          value={rate}
          onChange={(e) => setRate(Number(e.target.value))}
        >
          {[12, 30, 60].map((f) => (
            <option key={f} value={f}>
              {f} FPS
            </option>
          ))}
        </select>
        <button title={playing ? 'Tạm dừng mẫu' : 'Phát mẫu'} onClick={() => play(!playing)}>
          {playing ? <Pause /> : <Play />}
        </button>
        <button className="prime" onClick={() => apply(current)}>
          Áp dụng
        </button>
      </div>
      <div className="fc-row fc-tabs">
        {filters.map((f) => (
          <button
            key={f}
            aria-label={f === '★' ? 'Yêu thích' : f}
            aria-pressed={tab === f}
            onClick={() => filter(f)}
          >
            {f}
          </button>
        ))}
        <label className="fc-end">
          <Search />
          <input
            type="search"
            placeholder="Tìm hiệu ứng"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      {issue && <span role="alert">{issue}</span>}
      <div className="fc-grid" key={tab + query}>
        {items.map(({ p, i }) => (
          <div key={p.name}>
            <button
              className="fc-tile"
              aria-pressed={i === selected}
              onClick={() => choose(i)}
              onDoubleClick={() => apply(p)}
            >
              <Art id={i} />
              <span>{p.name}</span>
            </button>
            <button
              className="fc-star"
              aria-pressed={stars.includes(p.name)}
              title={'Yêu thích · ' + p.name}
              onClick={() => toggle(p.name)}
            >
              <Star fill={stars.includes(p.name) ? 'currentColor' : 'none'} />
            </button>
          </div>
        ))}
        {!items.length && (
          <p>
            {tab === '★' ? 'Bấm ngôi sao trên một hiệu ứng để lưu vào đây.' : 'Không tìm thấy hiệu ứng.'}
          </p>
        )}
      </div>
    </dialog>
  )
})
