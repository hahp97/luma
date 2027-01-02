import { paintWidgets, type LCDMetrics } from './widgets'
import { dimensions, imageBounds, sensors, type LCDProfile } from './lcd'

export function paintLCD(
  canvas: HTMLCanvasElement,
  p: LCDProfile,
  accent: string,
  en: boolean,
  now: Date,
  image: HTMLImageElement | HTMLVideoElement | null,
  readings?: LCDMetrics,
) {
  const [w, h] = dimensions(p)
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
  const c = canvas.getContext('2d')!
  const u = Math.min(w, h),
    tall = h > w,
    sec = Math.floor(now.getTime() / 1000)
  const ink = '#f3f7ff',
    muted = '#acb2c9',
    black = '#090b16'
  c.save()
  c.fillStyle = black
  c.fillRect(0, 0, w, h)
  if (image && (!('videoWidth' in image) || (image.videoWidth > 0 && image.readyState >= 2))) {
    const [iw, ih] =
      'videoWidth' in image
        ? [image.videoWidth, image.videoHeight]
        : [image.naturalWidth, image.naturalHeight]
    c.drawImage(image, ...imageBounds(iw, ih, w, h, p.fit, p.zoom, p.panX, p.panY))
    if (p.layout !== 'photo' && p.layout !== 'custom') {
      c.fillStyle = '#050716bf'
      c.fillRect(0, 0, w, h)
    }
  } else {
    const g = c.createRadialGradient(w * 0.77, h * 0.28, 0, w * 0.77, h * 0.28, w * 0.8)
    g.addColorStop(0, accent + '2c')
    g.addColorStop(1, accent + '00')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  }
  const text = (
    s: string,
    x: number,
    y: number,
    size: number,
    color = ink,
    weight = 650,
    align: CanvasTextAlign = 'center',
    max = w * 0.88,
  ) => {
    c.fillStyle = color
    c.textAlign = align
    c.textBaseline = 'middle'
    c.font = weight + ' ' + size + 'px "Segoe UI",sans-serif'
    c.fillText(s, x, y, max)
  }
  const bar = (x: number, y: number, width: number, height: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.roundRect(x, y, width, height, height / 2)
    c.fill()
  }
  const hh = now.getHours().toString().padStart(2, '0'),
    mm = now.getMinutes().toString().padStart(2, '0')
  const time = hh + ':' + mm
  const date = now.toLocaleDateString(en ? 'en-US' : 'vi-VN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
  const { cpu, load } = readings ? { cpu: readings.cpuTemp, load: readings.cpu } : sensors(sec)
  const temperature = cpu == null ? '—' : Math.round(cpu) + '°'
  const usage = load == null ? '—' : Math.round(load) + '%'
  const ratio = Math.min(1, Math.max(0, (cpu ?? 0) / 100))
  const source = readings ? (en ? 'SYSTEM METRICS' : 'THÔNG SỐ HỆ THỐNG') : en ? 'SIMULATED' : 'MÔ PHỎNG'
  if (p.layout === 'dual') {
    const split = p.split / 100
    for (const side of [0, 1]) {
      const start = side ? split : 0,
        share = side ? 1 - split : split
      const width = tall ? w : w * share,
        height = tall ? h * share : h
      const x = width / 2,
        y = height / 2,
        unit = Math.min(width, height)
      c.save()
      c.translate(tall ? 0 : w * start, tall ? h * start : 0)
      c.beginPath()
      c.rect(0, 0, width, height)
      c.clip()
      const metrics = Boolean(side) === p.swap
      const glow = c.createRadialGradient(x, y, 0, x, y, unit * 0.7)
      glow.addColorStop(0, (metrics ? accent : '#956bff') + '30')
      glow.addColorStop(1, '#090b1600')
      c.fillStyle = glow
      c.fillRect(0, 0, width, height)
      if (metrics) {
        const r = unit * 0.29
        c.lineCap = 'round'
        for (const [value, color] of [
          [1, '#ffffff20'],
          [ratio, accent],
        ] as const) {
          c.beginPath()
          c.lineWidth = unit * 0.028
          c.strokeStyle = color
          c.arc(x, y, r, Math.PI * 0.73, Math.PI * (0.73 + 1.54 * value))
          c.stroke()
        }
        text('CPU', x, y - unit * 0.107, unit * 0.048, muted)
        text(temperature, x, y + unit * 0.012, unit * 0.17, ink, 750)
        text((en ? 'LOAD  ' : 'TẢI  ') + usage, x, y + unit * 0.155, unit * 0.044, accent)
        text(source, x, y + unit * 0.35, unit * 0.035, muted)
      } else {
        text(p.caption, x, y - unit * 0.235, unit * 0.059, accent, 700, 'center', width * 0.78)
        text(time, x, y - unit * 0.035, unit * 0.219, ink, 750, 'center', width * 0.83)
        bar(x - unit * 0.31, y + unit * 0.127, unit * 0.62, unit * 0.01, '#ffffff30')
        bar(
          x - unit * 0.31,
          y + unit * 0.127,
          (unit * 0.62 * (now.getSeconds() + 1)) / 60,
          unit * 0.01,
          accent,
        )
        text(date.toUpperCase(), x, y + unit * 0.239, unit * 0.051, muted, 600, 'center', width * 0.78)
      }
      c.restore()
    }
  } else if (p.layout === 'dashboard') {
    const r = u * (tall ? 0.322 : w === h ? 0.207 : 0.267),
      x = tall ? w * 0.5 : w * 0.27,
      y = tall ? h * 0.33 : h * 0.5
    text(p.caption, w * 0.065, h * 0.102, u * 0.057, accent, 750, 'left', w * 0.59)
    text(time, w * 0.935, h * 0.102, u * 0.057, ink, 650, 'right')
    const arc = (ratio: number, width: number, stroke: string) => {
      c.beginPath()
      c.strokeStyle = stroke
      c.lineWidth = width
      c.lineCap = 'round'
      c.arc(x, y, r, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * ratio))
      c.stroke()
    }
    arc(1, u * 0.05, '#ffffff1f')
    const g = c.createLinearGradient(x - r, y, x + r, y)
    g.addColorStop(0, '#8750ff')
    g.addColorStop(1, accent)
    c.beginPath()
    c.strokeStyle = g
    c.arc(x, y, r, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * ratio))
    c.stroke()
    text(temperature, x, y, r * 0.88, ink, 750)
    text('CPU', x, y + r * 0.62, r * 0.25, muted)
    const start = tall ? w * 0.12 : w * 0.54,
      end = tall ? w * 0.88 : w * 0.93,
      base = tall ? h * 0.62 : h * 0.33
    text(en ? 'LOAD' : 'TẢI', start, base, u * 0.05, muted, 600, 'left')
    text(usage, end, base, u * 0.08, ink, 700, 'right')
    bar(start, base + u * 0.085, end - start, u * 0.024, '#ffffff25')
    bar(start, base + u * 0.085, ((end - start) * (load ?? 0)) / 100, u * 0.024, accent)
    const bottom = tall ? h * 0.83 : h * 0.755
    if (readings) {
      const gpu = readings.gpu == null ? '—' : Math.round(readings.gpu) + '%'
      const gpuTemp = readings.gpuTemp == null ? '—' : Math.round(readings.gpuTemp) + '°'
      text('GPU', start, bottom - u * 0.035, u * 0.05, muted, 600, 'left')
      text(
        gpuTemp + '  ' + gpu,
        end,
        bottom - u * 0.035,
        u * 0.061,
        ink,
        700,
        'right',
        end - start - u * 0.105,
      )
    } else
      for (let i = 0; i < 30; i++) {
        const value = sensors(sec + i - 29).load / 65
        bar(
          start + (i * (end - start)) / 30,
          bottom - value * u * 0.168,
          (end - start) / 47,
          u * 0.168 * value,
          i < 19 ? '#9673fe' : accent,
        )
      }
    text(
      readings ? source : en ? 'SIMULATED DATA' : 'DỮ LIỆU MÔ PHỎNG',
      w / 2,
      h * 0.925,
      u * 0.043,
      muted,
      650,
    )
  } else if (p.layout === 'clock') {
    text(p.caption, w / 2, h * 0.19, u * 0.075, accent)
    text(time, w / 2, h * 0.455, Math.min(u * 0.375, w * 0.299), ink, 750)
    const n = now.getSeconds()
    for (let i = 0; i < 60; i++)
      bar(
        w * (0.1 + (0.8 * i) / 60),
        h * 0.665,
        w * 0.008,
        i % 5 ? u * 0.03 : u * 0.053,
        i <= n ? accent : '#ffffff3d',
      )
    text(date.toUpperCase(), w / 2, h * 0.823, u * 0.066, muted)
  } else if (p.layout === 'text') {
    text(p.caption, w / 2, h * 0.495, u * 0.3, accent, 800)
  } else if (!image && p.layout === 'photo' && !p.widgets.length) {
    text(en ? 'Choose a picture' : 'Chọn ảnh nền', w / 2, h * 0.5, u * 0.086, muted)
  }
  paintWidgets(c, p.widgets, now, readings)
  c.fillStyle = 'rgba(0,0,0,' + (1 - p.brightness / 100) + ')'
  c.fillRect(0, 0, w, h)
  c.restore()
}
