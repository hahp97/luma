import { BrowserWindow } from 'electron'
import { setTimeout as wait } from 'node:timers/promises'
import { capture } from './checkEditor'

// Two solid frames with 400ms holds. No external codec, network or USB access.
function dropGif() {
  const bytes = Array.from(new TextEncoder().encode('GIF89a'))
  bytes.push(32, 0, 32, 0, 128, 0, 0, 255, 0, 0, 0, 0, 255)
  for (const color of [0, 1]) {
    bytes.push(33, 249, 4, 4, 40, 0, 0, 0, 44, 0, 0, 0, 0, 32, 0, 32, 0, 0, 2)
    let bits = 0,
      used = 0
    const data: number[] = []
    function code(n: number) {
      bits |= n << used
      used += 3
      if (used >= 8) {
        data.push(bits & 255)
        bits >>= 8
        used -= 8
      }
    }
    for (let i = 0; i < 1024; i++) {
      code(4)
      code(color)
    }
    code(5)
    if (used) data.push(bits)
    while (data.length) {
      const block = data.splice(0, 255)
      bytes.push(block.length, ...block)
    }
    bytes.push(0)
  }
  bytes.push(59)
  const dataTransfer = new DataTransfer()
  dataTransfer.items.add(new File([new Uint8Array(bytes)], 'Aurora.gif', { type: 'image/gif' }))
  document
    .querySelector('.lcd-upload')!
    .dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }))
}
export async function checkShell(w: BrowserWindow, dir: string) {
  const count = BrowserWindow.getAllWindows().length
  const run = (expr: string) => w.webContents.executeJavaScript(expr, true)
  async function until(expr: string) {
    for (let i = 0; i < 90; i++) {
      if (await run(expr)) return
      await wait(90)
    }
    throw Error(
      'Single window check: ' + expr + ' ' + (await run('document.body.innerText.slice(0,580)')),
    )
  }
  async function go(id: string) {
    await run("document.querySelector('[data-tab=" + id + "]').click()")
    await until("document.querySelector('.luma-shell').dataset.page==='" + id + "'")
  }
  await until("!!document.querySelector('.luma-home')")
  await capture(w, dir, 'overview')
  await until('window.luma.read().then(s=>s.ledStart===5)')
  await go('studio')
  await until("document.querySelector('.st-inspector [data-master-light]')?.getClientRects().length>0")
  for (const value of [0, 41, 85]) {
    await run(
      `(()=>{const i=document.querySelector('[data-master-light]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,${value}); i.dispatchEvent(new Event('input',{bubbles:true}))})()`,
    )
    await until(
      'window.luma.read().then(s=>s.brightness===' +
        value +
        '&&s.frame.flat().some(Boolean)===' +
        Boolean(value) +
        '&&s.ledStart===' +
        value +
        ')',
    )
  }
  await capture(w, dir, 'effects-brightness')
  await go('output')
  await until("!!document.querySelector('.effect-shortcut')")
  await run("document.querySelector('.effect-shortcut').click()")
  await until(
    "document.querySelector('.luma-shell').dataset.page==='studio' && document.querySelector('[data-master-light]')?.value==='85'",
  )
  await go('lighting')
  await run("document.querySelector('[data-layout-preview]').click()")
  await until('window.luma.read().then(s=>s.studio.overlay)')
  await go('output')
  await until(
    "!!document.querySelector('[data-usb=led]') && !document.querySelector('.lab details').open",
  )
  await until('window.luma.read().then(s=>s.studio.overlay)')
  await until(
    "!document.querySelector('.physical-led input[type=range]')&&document.querySelector('[data-usb=led]').innerText.includes('85%')",
  )
  await capture(w, dir, 'connections')
  await run("document.querySelector('.lcd-connection button').click()")
  await until(
    "document.querySelector('.luma-shell').dataset.page==='lcd' && !!document.querySelector('.lcd-upload')",
  )
  // Edit layers using the same controls as the compact LCD sidebar.
  const clickWidget = async (query: string) => {
    const el = 'document.querySelector(' + JSON.stringify(query) + ')'
    await until(el + '?.getClientRects().length>0 && !' + el + '.disabled')
    await run(el + '.click()')
  }
  await clickWidget('[data-lcd=custom]')
  await clickWidget('[data-pane=widgets]')
  await until("document.querySelectorAll('[data-widget-add]').length===8")
  await capture(w, dir, 'lcd-add-layer')
  await clickWidget('[data-widget-add=text]')
  await until(
    "!!document.querySelector('[data-widget=text]') && !document.querySelector('.layer-picker')",
  )
  await capture(w, dir, 'lcd-text-layer')
  await clickWidget('[data-widget=add]')
  await clickWidget('[data-widget-add=clock]')
  await until("!!document.querySelector('.lcd-widget-reading')")
  await clickWidget('[data-widget-layer="0"]')
  await until("document.querySelector('[data-widget=text]')?.value==='LUMA'")
  const point = await run(`(() => {
    const r = document.querySelector('[data-widget-index="1"]').getBoundingClientRect()
    return { x: Math.round(r.x + r.width/2), y: Math.round(r.y + r.height/2) }
  })()`)
  for (const type of ['mouseDown', 'mouseUp'] as const) {
    w.webContents.sendInputEvent({ type, x: point.x, y: point.y, button: 'left', clickCount: 1 })
    await wait(95)
  }
  await until(
    "document.querySelector('[data-widget-layer=\"1\"]')?.getAttribute('aria-pressed')==='true'",
  )
  await clickWidget('[data-widget-layer="0"]')
  await clickWidget('[data-widget=front]')
  await until("document.querySelector('.layer-list button').innerText.includes('LUMA')")
  await clickWidget('[data-widget=duplicate]')
  await until("document.querySelectorAll('[data-widget-layer]').length===3")
  await until("document.querySelectorAll('[data-widget-layer] small').length===2")
  await clickWidget('[data-widget=delete]')
  await until("document.querySelectorAll('[data-widget-layer]').length===2")
  await capture(w, dir, 'lcd-layers')
  await clickWidget('.layer-placement summary')
  await until("document.querySelector('[data-widget=x]').getClientRects().length===1")
  await clickWidget('.layer-placement summary')
  w.setSize(960, 680)
  await wait(300)
  await until(
    "Array.from(document.querySelectorAll('.lcd-tools,.layer-list,.lcd-widgets')).every(el=>el.scrollWidth<=el.clientWidth+1)",
  )
  await capture(w, dir, 'lcd-layers-compact')
  w.setSize(1440, 860)
  await clickWidget('[data-widget=delete]')
  await until("document.querySelectorAll('[data-widget-layer]').length===1")
  await clickWidget('[data-widget=delete]')
  await until("document.querySelectorAll('[data-widget-add]').length===8")
  await clickWidget('[data-pane=layout]')
  console.log('LCD layer picker, canvas selection, reorder, duplication, position and compact layout OK')
  await run('(' + dropGif.toString() + ')()')
  const draft = "JSON.parse(localStorage.getItem('luma.lcd.draft.1'))"
  await until(
    draft +
      ".clip?.name==='Aurora.gif' && document.querySelector('[data-video=panel]').dataset.status==='ready'",
  )
  const sample =
    "(()=>{const c=document.querySelector('.lcd-stage canvas');return c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data})()"
  await until(sample + '[0]>' + sample + '[2]+60')
  await until(sample + '[2]>' + sample + '[0]+60')
  await run(
    `document.querySelector('[data-pane=widgets]').click(); window.savedPlayer=document.querySelector('[data-video=source]'); document.querySelector('[data-widget-add=cpuMHz]').click()`,
  )
  await until(draft + ".widgets.some(w=>w.kind==='cpuMHz')")
  await until(
    "getComputedStyle(document.querySelector('[data-widget-index]')).backgroundColor==='rgba(0, 0, 0, 0)'",
  )
  await capture(w, dir, 'gif-import')
  await until('window.luma.read().then(s=>s.studio.overlay)')
  await go('studio')
  await until('!!document.querySelector("[data-open-lcd]")')
  await run("document.querySelector('[data-open-lcd]').click()")
  await until("document.querySelector('.luma-shell').dataset.page==='lcd'")
  await run("window.luma.open('rgb')")
  await until("document.querySelector('.luma-shell').dataset.page==='rgb'")
  await go('home')
  await until("document.querySelector('.lh-screen canvas')?.hidden===false")
  await until('window.luma.read().then(s=>!s.studio.overlay)')
  const corner = sample.replace('c.width/2,c.height/2', '16,16')
  await until(corner + '[0]>' + corner + '[2]+60')
  await until(corner + '[2]>' + corner + '[0]+60')
  await go('lcd')
  await until(
    "window.savedPlayer===document.querySelector('[data-video=source]') && !window.savedPlayer.paused",
  )
  await until('window.luma.read().then(s=>!s.outputs.led.active && !s.outputs.lcd.active)')
  if (BrowserWindow.getAllWindows().length !== count) throw Error('Unexpected popout')
  await go('home')
  w.setSize(960, 680)
  await wait(250)
  await until(
    "document.querySelector('.luma-home').scrollWidth<=document.querySelector('.luma-home').clientWidth+1",
  )
  await capture(w, dir, 'overview-compact')
  w.setSize(1440, 860)
  console.log('Single window, retained GIF decoder, RGB navigation, clock widget and LED brightness OK')
}
