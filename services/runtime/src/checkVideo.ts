import type { BrowserWindow } from 'electron'
import { setTimeout as wait } from 'node:timers/promises'
import fs from 'node:fs'
import path from 'node:path'
import { capture } from './checkEditor'

// This fixture is created entirely in the offscreen renderer. No camera or microphone.
async function createClip() {
  const source = document.createElement('canvas')
  source.width = 320
  source.height = 480
  const ctx = source.getContext('2d')!
  const stream = source.captureStream(24)
  const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' })
  const chunks: Blob[] = []
  const done = new Promise<void>((resolve, reject) => {
    recorder.ondataavailable = (event) => chunks.push(event.data)
    recorder.onstop = () => resolve()
    recorder.onerror = () => reject(Error('Cannot record video fixture'))
  })
  try {
    recorder.start()
    const start = performance.now()
    let t = 0
    do {
      t = (performance.now() - start) / 1000
      const hue = t < 1.15 ? '#fa3970' : '#2675ff'
      const g = ctx.createLinearGradient(0, 0, 0, 480)
      g.addColorStop(0, '#080b1a')
      g.addColorStop(0.5, hue)
      g.addColorStop(1, '#09031f')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 320, 480)
      ctx.strokeStyle = '#ffffff80'
      ctx.lineWidth = 2
      for (let i = 0; i < 12; i++) {
        ctx.beginPath()
        ctx.ellipse(160, 240, 42 + 14 * i, 58 + 22 * i, t * 2 + i / 10, 0, Math.PI * 2)
        ctx.stroke()
      }
      await new Promise((resolve) => setTimeout(resolve, 56))
    } while (t < 2.5)
    recorder.stop()
    await done
    const files = new DataTransfer()
    files.items.add(new File(chunks, 'Orbit.webm', { type: 'video/webm' }))
    const input = document.querySelector<HTMLInputElement>('[data-video=file]')!
    input.files = files.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  } finally {
    stream.getTracks().forEach((track) => track.stop())
  }
}

// Decode the downloaded result independently, including WebMs without a duration header.
async function verifyClip(base64: string, wide = false) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes], { type: 'video/webm' }))
  const v = document.createElement('video')
  v.muted = true
  const c = document.createElement('canvas').getContext('2d')!
  const channels = new Set<string>()
  const sample = () => {
    if (v.readyState < 2) return
    c.drawImage(v, v.videoWidth / 2, v.videoHeight / 2, 1, 1, 0, 0, 1, 1)
    const [r, , b] = c.getImageData(0, 0, 1, 1).data
    if (r > b + 40) channels.add('red')
    if (b > r + 40) channels.add('blue')
  }
  const timer = setInterval(sample, 40)
  try {
    v.src = url
    await new Promise<void>((resolve, reject) => {
      const limit = setTimeout(() => reject(Error('Export playback timeout')), 8000)
      v.onended = () => {
        clearTimeout(limit)
        resolve()
      }
      v.onerror = () => {
        clearTimeout(limit)
        reject(Error('Cannot decode exported WebM'))
      }
      v.play().catch(reject)
    })
    if (wide) {
      if (v.videoWidth !== 2400 || v.videoHeight !== 1080 || Math.abs(v.currentTime - 1.8) > 0.14)
        throw Error('Unexpected Wonder Vision video dimensions or duration')
      return
    }
    if (v.videoWidth !== 320 || v.videoHeight !== 480 || channels.size !== 2)
      throw Error('Unexpected WebM output ' + [v.videoWidth, v.videoHeight, ...channels].join(' '))
  } finally {
    clearInterval(timer)
    v.pause()
    URL.revokeObjectURL(url)
  }
}

export async function checkVideo(lcd: BrowserWindow, editor: BrowserWindow, dir: string) {
  const run = (code: string, w = lcd) => w.webContents.executeJavaScript(code, true)
  const q = (selector: string) => 'document.querySelector(' + JSON.stringify(selector) + ')'
  const video = q('[data-video=source]')
  const draft = "JSON.parse(localStorage.getItem('luma.lcd.draft.1'))"
  const ready = q('[data-video=panel]') + "?.dataset.status==='ready'"
  async function until(expr: string, w = lcd) {
    for (let i = 0; i < 100; i++) {
      if (await run(expr, w)) return
      await wait(80)
    }
    throw Error(
      'LCD video check: ' +
        JSON.stringify(await run(draft + '.clip')) +
        expr +
        ' ' +
        (await run("document.querySelector('.lcd-studio')?.innerText.slice(0,600)", w)),
    )
  }
  async function click(selector: string) {
    const button = q(selector)
    await until(button + ' && !' + button + '.disabled')
    await run(button + '.click()')
    await wait(110)
  }
  async function set(selector: string, value: string) {
    await run(`(()=>{
      const input = ${q(selector)}
      input.focus()
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input),'value').set.call(input,${JSON.stringify(value)})
      input.dispatchEvent(new Event('input',{bubbles:true}))
      input.dispatchEvent(new Event('change',{bubbles:true}))
    })()`)
    await wait(80)
    await run(
      `(()=>{const input=${q(selector)};input.blur(); if(input.type==='number' && input.isConnected)input.dispatchEvent(new FocusEvent('focusout',{bubbles:true}))})()`,
    )
    await wait(80)
  }
  await click('[data-lcd=photo]')
  await set('.lcd-name', 'Orbit')
  await run('(' + createClip.toString() + ')()')
  await until(ready)
  await until(ready, editor)
  await until(video + '.muted && !' + video + '.paused && ' + video + '.currentTime>0.12')
  await click('[data-video=play]')
  await until(video + '.paused')
  await set('[data-video=start]', '0.2')
  await set('[data-video=end]', '2')
  const trimmed = draft + '.clip?.start===0.2 && ' + draft + '.clip?.end===2'
  await until(trimmed)
  const pixel = q('.lcd-stage canvas') + ".getContext('2d').getImageData(160,240,1,1).data"
  await set('[data-video=seek]', '0.5')
  await until(pixel + '[0] > ' + pixel + '[2]+40')
  await set('[data-video=seek]', '1.6')
  await until(pixel + '[2] > ' + pixel + '[0]+40')
  await set('[data-video=speed]', '1.5')
  await until(video + '.playbackRate===1.5', editor)
  await click('[data-video=loop]')
  await until(draft + '.clip.loop===false')
  await click('[data-video=play]')
  await until(video + '.paused && Math.abs(' + video + '.currentTime-2)<0.05')
  await click('[data-video=loop]')
  await until(draft + '.clip.loop===true')
  await click('[data-video=follow]')
  await until(q('[data-video=seek]') + '.disabled', editor)
  await run("window.luma.send({op:'transport',action:'seek',time:0.8})", editor)
  for (const w of [editor, lcd])
    await until(video + '.paused && Math.abs(' + video + '.currentTime-1.4)<0.06', w)
  await run("window.luma.send({op:'transport',action:'play'})", editor)
  await until('!' + video + '.paused')
  await run("window.luma.send({op:'transport',action:'stop'})", editor)
  await until(video + '.paused && Math.abs(' + video + '.currentTime-0.2)<0.06')
  console.log('Studio seek, play and stop synchronized across LCD windows')
  await click('[data-video=follow]')
  await until('!' + q('[data-video=seek]') + '.disabled')
  await set('[data-video=speed]', '1')
  await set('[data-video=seek]', '1.6')
  await until(pixel + '[2] > ' + pixel + '[0]+40')
  await click('[data-lcd=save]')
  await until("!!document.querySelector('.lcd-profiles option[value=Orbit]')", editor)
  await run("document.querySelector('[data-video=panel]').scrollIntoView({block:'nearest'})")
  await capture(lcd, dir, 'video-editor')
  await capture(editor, dir, 'lcd-video')
  async function exported(filename: string, wide: boolean) {
    const output = path.join(dir, filename)
    const download = new Promise<string>((resolve) => {
      lcd.webContents.session.once('will-download', (_, item) => {
        item.setSavePath(output)
        item.once('done', (_, state) => resolve(state))
      })
    })
    const errors: string[] = []
    const observe = (details: { message: string }) => {
      if (details.message) errors.push(details.message)
    }
    lcd.webContents.on('console-message', observe)
    const started = Date.now()
    await click('[data-lcd=record]')
    const timeout = async () => {
      for (let i = 0; i < 180; i++) {
        await wait(500)
        if (errors.some((s) => s.includes('WebM'))) return 'renderer'
        if (finished) return 'saved'
      }
      return 'timeout'
    }
    let finished = false
    const result = await Promise.race([download, timeout()])
    finished = true
    lcd.webContents.removeListener('console-message', observe)
    if (result !== 'completed') {
      const detail = await run(
        `JSON.stringify({progress:document.querySelector('[data-lcd=record]')?.innerText,notice:document.querySelector('.lcd-library [role=status]')?.innerText,status:document.querySelector('[data-video=panel]')?.dataset.status,video:document.querySelector('video')?.readyState})`,
      )
      throw Error('WebM export ' + filename + ' ' + result + ' ' + detail + ' ' + errors.join(', '))
    }
    console.log(filename, 'saved in', Date.now() - started, 'ms')
    const bytes = fs.readFileSync(output)
    if (bytes.length < 256 || bytes.readUInt32BE(0) !== 0x1a45dfa3) throw Error('Invalid WebM header')
    await run(
      '(' + verifyClip.toString() + ')(' + JSON.stringify(bytes.toString('base64')) + ',' + wide + ')',
    )
  }
  await exported('orbit.webm', false)
  // A new renderer cannot rely on the previous window's object URL.
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error('LCD reload timed out')), 10000)
    lcd.webContents.once('did-finish-load', () => {
      clearTimeout(timeout)
      resolve()
    })
    lcd.webContents.reload()
  })
  await until(ready + ' && ' + trimmed + ' && ' + video + '.videoWidth===320')
  await set('.lcd-profiles', 'Midnight')
  await until(draft + '.name==="Midnight" && !' + draft + '.clip')
  await set('.lcd-profiles', 'Orbit')
  await until(ready + ' && ' + trimmed)
  await click('[data-lcd=wonder]')
  await set('[data-crop=zoom]', '125')
  await until(draft + '.zoom===125 && ' + draft + '.layout==="dual"')
  await until(
    q('.lcd-stage canvas') + '.width===2400 && ' + q('.lcd-stage canvas') + '.height===1080',
    editor,
  )
  await capture(editor, dir, 'wonder-video')
  // The second preview exists only for the cross-renderer sync assertions.
  // Stop it before encoding to match the production single-window workload.
  await run(
    "if(!document.querySelector('[data-video=source]').paused)document.querySelector('[data-video=play]').click()",
    editor,
  )
  await until(video + '.paused', editor)
  await exported('wonder-vision.webm', true)
  console.log('Wonder Vision 2400 x 1080 video decoded OK')
  await set('.lcd-profiles', 'Midnight')
  await until(draft + '.name==="Midnight" && !' + draft + '.clip')
  await click('[data-lcd=rotate]')
  await until(q('.lcd-stage canvas') + '.height===480', editor)
  console.log(
    'Local WebM import, trim, playback, seek, profile recall, cross-window reload and export OK',
  )
}
