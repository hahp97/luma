import type { BrowserWindow } from 'electron'
import { deepStrictEqual } from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
const pause = (ms = 110) => new Promise((resolve) => setTimeout(resolve, ms))
export async function capture(w: BrowserWindow, dir: string, name: string) {
  await w.webContents.executeJavaScript(
    'document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))',
  )
  await pause(260)
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('No render: ' + name)), 10000)
    w.webContents.once('paint', (_e, _dirty, image) => {
      clearTimeout(timer)
      fs.writeFileSync(path.join(dir, name + '.png'), image.toPNG())
      resolve()
    })
    w.webContents.invalidate()
  })
}
export async function checkEditor(w: BrowserWindow, dir: string) {
  const wc = w.webContents
  const run = (js: string) => wc.executeJavaScript(js)
  async function click(text: string) {
    await run(
      "Array.from(document.querySelectorAll('button')).filter(b=>b.getClientRects().length>0).find(b=>b.textContent.trim()===" +
        JSON.stringify(text) +
        '||b.title===' +
        JSON.stringify(text) +
        ')?.click()',
    )
    await pause()
  }
  async function assertJS(expr: string) {
    if (!(await run(expr))) throw Error('Editor smoke: ' + expr)
  }
  await assertJS("!!document.querySelector('.luma-home')")
  await run("document.querySelector('[data-tab=lighting]').click()")
  await pause(250)
  await capture(w, dir, 'led-layout')
  const total =
    'Array.from(document.querySelectorAll(".instance")).filter(x=>x.getClientRects().length).length'
  await assertJS(total + '===10')
  await click('Tín hiệu')
  await assertJS(
    "document.querySelectorAll('.node').length===10 && document.querySelectorAll('.marked').length===3",
  )
  await capture(w, dir, 'signals')
  await click('Song song')
  await click('Áp dụng')
  const saved = "JSON.parse(localStorage.getItem('luma.workspace.1'))"
  await assertJS(saved + '.fans[1].source===' + saved + '.fans[0].id && ' + saved + '.fans[1].start===0')
  await click('Mirror')
  await click('Áp dụng')
  await assertJS(saved + '.fans[2].mirrored===true')
  await click('Hoàn tác kết nối')
  await assertJS("document.querySelector('.routing .chosen').textContent==='Song song'")
  await click('Làm lại kết nối')
  await assertJS("document.querySelector('.routing .chosen').textContent==='Mirror'")
  await click('Nháy thử')
  await assertJS(
    'window.luma.read().then(s=>s.kind==="virtual"&&s.frame.flat().filter(Boolean).length===8)',
  )
  await click('Từng LED')
  await assertJS('window.luma.read().then(s=>s.frame.flat().filter(Boolean).length===1)')
  await click('Dừng dò')
  await assertJS('window.luma.read().then(s=>s.frame.flat().filter(Boolean).length===280)')
  await click('LED View')
  await capture(w, dir, 'mirror')
  await click('Nháy thử')
  await assertJS('window.luma.read().then(s=>s.frame[0][0]!==0)')
  await pause(650)
  await assertJS('window.luma.read().then(s=>s.frame.flat().every(v=>!v))')
  await click('Dừng dò')
  await click('Quét tự động')
  await click('Ánh sáng')
  await assertJS('window.luma.read().then(s=>s.frame.flat().filter(Boolean).length===280)')
  await click('Hoàn tác · Ctrl Z')
  await click('Hoàn tác · Ctrl Z')
  await assertJS(saved + '.fans[2].start===40')
  await click('LED View')
  await assertJS('document.querySelectorAll(".points").length===10')
  await capture(w, dir, 'field-led')
  const pt = await run(
    "(()=>{const b=document.querySelector('.instance').getBoundingClientRect();return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)}})()",
  )
  const mouse = (type: 'mouseMove' | 'mouseDown' | 'mouseUp', x: number, y: number) =>
    wc.sendInputEvent({
      type,
      x,
      y,
      button: 'left',
      clickCount: 1,
      ...(type === 'mouseMove' ? { modifiers: ['leftbuttondown' as const] } : {}),
    })
  mouse('mouseDown', pt.x, pt.y)
  await pause()
  mouse('mouseMove', pt.x + 40, pt.y + 23)
  await pause()
  mouse('mouseUp', pt.x + 40, pt.y + 23)
  await pause()
  await assertJS("JSON.parse(localStorage.getItem('luma.workspace.1')).fans[0].x>220")
  await click('Hoàn tác · Ctrl Z')
  await assertJS("JSON.parse(localStorage.getItem('luma.workspace.1')).fans[0].x===220")
  await click('Tô LED · B')
  await run(
    "document.querySelector('.instance [data-led]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))",
  )
  await pause()
  await assertJS(
    "Object.keys(JSON.parse(localStorage.getItem('luma.workspace.1')).fans[0].ink).length===1",
  )
  await click('Hoàn tác · Ctrl Z')
  await click('Chọn · V')
  mouse('mouseDown', pt.x, pt.y)
  mouse('mouseUp', pt.x, pt.y)
  await pause()
  await run(
    "document.querySelector('.instance').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))",
  )
  await pause()
  await assertJS('!!document.querySelector(\'[aria-label="Cổng ảo"]\')')
  await run("window.dispatchEvent(new KeyboardEvent('keydown',{key:'a',ctrlKey:true}))")
  await pause()
  await assertJS("document.querySelectorAll('.picked').length===10")
  await assertJS(
    `!document.querySelector('.inspector .xy, .inspector input[aria-label="Khoảng cách"], .inspector [title="Xoay 90° · R"], .inspector [title="Lật · F"]')`,
  )
  const orientations = () =>
    run(saved + '.fans.map(f=>[f.angle,f.flip])') as Promise<[number, boolean][]>
  const original = await orientations()
  for (const key of ['r', 'f']) {
    await run("window.dispatchEvent(new KeyboardEvent('keydown',{key:'" + key + "'}))")
    await pause()
  }
  deepStrictEqual(
    await orientations(),
    original.map(([angle, flip]) => [(angle + 90) % 360, !flip]),
  )
  await click('Hoàn tác · Ctrl Z')
  await click('Hoàn tác · Ctrl Z')
  deepStrictEqual(await orientations(), original)
  await run("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))")
  await pause()
  mouse('mouseDown', pt.x, pt.y)
  mouse('mouseUp', pt.x, pt.y)
  await pause()
  await click('Nhân bản')
  await assertJS(total + '===13')
  await click('Hoàn tác · Ctrl Z')
  await click('Xem thử')
  await assertJS("document.querySelector('.bar').textContent.includes('Tạm dừng')")
  await assertJS("window.luma.read().then(s=>s.kind==='virtual' && s.frame[3].every(v=>v===0))")
  await click('Tạm dừng')
  await assertJS('window.luma.read().then(s=>s.frame[3].some(v=>v!==0))')
  await click('Thiết bị')
  await click('Realistic View')
  await assertJS("document.querySelectorAll('.fan-preview .fan-shell path').length===10")
  await run(
    `(()=>{const s=document.querySelector('[aria-label="Kiểu khung"]');s.value='photo';s.dispatchEvent(new Event('change',{bubbles:true}))})()`,
  )
  await assertJS("!!document.querySelector('.fan-preview .housing')")
  await run(
    `(()=>{const s=document.querySelector('[aria-label="Kiểu khung"]');s.value='square';s.dispatchEvent(new Event('change',{bubbles:true}))})()`,
  )
  await assertJS("!!document.querySelector('.fan-preview .fan-shell')")
  await capture(w, dir, 'builder')
  await click('Mặt bên')
  await capture(w, dir, 'side')
  await click('Mặt trước')
  await click('LED View')
  await capture(w, dir, 'builder-led')
  await click('Hiệu chỉnh thứ tự')
  await assertJS("document.querySelectorAll('.mapping-row').length===20")
  await run(
    "(()=>{const rows=document.querySelectorAll('.mapping-row'),dt=new DataTransfer();for(const [i,type] of [[0,'dragstart'],[3,'dragover'],[3,'drop']])rows[i].dispatchEvent(new DragEvent(type,{dataTransfer:dt,bubbles:true,cancelable:true}))})()",
  )
  await pause()
  await assertJS("document.querySelector('.fan-preview [data-led]').dataset.led==='3'")
  await capture(w, dir, 'calibration')
  await click('Theo vùng')
  await assertJS("document.querySelectorAll('.mapping-row').length===7")
  await click('Dịch xuống')
  await assertJS("document.querySelector('.fan-preview [data-led]').dataset.led==='5'")
  await click('Khôi phục thứ tự mặc định')
  await click('Về vùng LED')
  await click('Vẽ dải tùy chỉnh')
  const sketch = await run(
    "(()=>{const b=document.querySelector('.trace').getBoundingClientRect();return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/3)}})()",
  )
  for (const p of [0, 35, 80]) {
    mouse('mouseDown', sketch.x + p, sketch.y)
    mouse('mouseUp', sketch.x + p, sketch.y)
    await pause()
  }
  await click('Xong')
  await assertJS("document.querySelectorAll('.fan-preview [data-led]').length===28")
  await click('Xóa dải')
  await assertJS("document.querySelectorAll('.fan-preview [data-led]').length===20")
  await click('Dò thứ tự LED')
  await assertJS("!!document.querySelector('.scan')")
  await click('Kết thúc dò')
  await run('document.querySelectorAll(".blocks input")[1].click()')
  await pause()
  await click('Thêm vào sơ đồ')
  await assertJS(total + '===13')
  await assertJS("JSON.parse(localStorage.getItem('luma.workspace.1')).templates.length===2")
  await click('Hoàn tác · Ctrl Z')
  await assertJS(total + '===10')
  await click('Realistic View')
  await click('Thư viện')
  const exported = path.join(dir, 'sample.fan.json')
  const ready = new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), 6000)
    wc.session.once('will-download', (_, item) => {
      item.setSavePath(exported)
      item.once('done', (_, state) => {
        clearTimeout(timer)
        resolve(state === 'completed')
      })
    })
  })
  await click('Xuất mẫu JSON')
  if (!(await ready)) throw Error('Export failed')
  const raw = fs.readFileSync(exported, 'utf8')
  await run(
    "(()=>{const input=document.querySelector('input[type=file]'),dt=new DataTransfer();dt.items.add(new File([" +
      JSON.stringify(raw) +
      "],'fan.json',{type:'application/json'}));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}))})()",
  )
  await pause(250)
  await assertJS(
    saved + '.templates.length===2 && ' + saved + '.templates[0].id!==' + saved + '.templates[1].id',
  )
  await click('Đóng')
  await click('Hoàn tác · Ctrl Z')
  await click('Lưu bố trí')
  const loaded = new Promise<void>((resolve) => wc.once('did-finish-load', () => resolve()))
  wc.reload()
  await loaded
  for (let i = 0; i < 60; i++) {
    if (await run("!!document.querySelector('[data-tab=lighting]')")) break
    await pause()
  }
  await click('Ánh sáng')
  for (let i = 0; i < 50; i++) {
    if (await run(total + '===10')) break
    await pause()
  }
  await assertJS(total + '===10')
  await click('Thiết bị')
  await click('Cover dây nguồn')
  await assertJS("document.querySelectorAll('.fan-preview .cable [data-led]').length===60")
  await click('VGA 16-pin')
  await assertJS("document.querySelectorAll('.fan-preview .cable [data-led]').length===48")
  await click('Main 24-pin')
  await click('Uốn dây')
  await run(
    "(()=>{const input=document.querySelector('[aria-label=\"Chiều dài dây\"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'75');input.dispatchEvent(new Event('input',{bubbles:true}))})()",
  )
  await pause()
  await run(
    "(()=>{const b=document.querySelectorAll('.cable-grip')[1];for(let i=0;i<18;i++)b.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}))})()",
  )
  await pause()
  await assertJS(
    "document.querySelectorAll('.cable-grip').length===2&&document.querySelector('.cable-grip').style.left!=='50%'",
  )
  await capture(w, dir, 'cable-shape')
  await click('Xong')
  await capture(w, dir, 'cable')
  await click('Thêm vào sơ đồ')
  await assertJS(total + '===11')
  await capture(w, dir, 'cable-field')
  await click('Studio')
  await pause(400)
  const layers = 'window.luma.read().then(s=>s.studio.config.layers)'
  const before = await run(layers)
  for (const name of ['Meteor Rain', 'Ion Express']) {
    await click('Fan Collection')
    await click('Cables')
    await click(name)
    await click('Áp dụng')
    await pause(350)
    const after = await run(layers)
    if (after.at(-1)?.name !== name || JSON.stringify(after.slice(0, -1)) !== JSON.stringify(before))
      throw Error('Cable overlay: ' + name)
    if (name === 'Meteor Rain') await capture(w, dir, 'cable-studio')
  }
  await click('Hoàn tác cảnh')
  await click('Hoàn tác cảnh')
  await click('Dừng')
  await assertJS('window.luma.read().then(s=>!s.studio.playing)')
  await click('Ánh sáng')
  await click('Hoàn tác · Ctrl Z')
  await assertJS(total + '===10')
  await click('Thiết bị')
  await click('Mẫu quạt mới')
  await click('Cover dây nguồn')

  await click('Thêm vào sơ đồ')
  await click('Thiết bị')
  await click('Mẫu quạt mới')
  await click('Cover dây nguồn')
  await click('Dây nguồn VGA')
  await click('Thêm vào sơ đồ')
  await assertJS(total + '===12')
  await click('Studio')
  await pause(400)
  await assertJS(
    "Array.from(document.querySelectorAll('.cable [data-led]')).filter(x=>x.getClientRects().length).length===80",
  )
  await click('Fan Collection')
  await click('Relay')
  await click('Relay Comet')
  await click('Áp dụng')
  await pause(450)
  await assertJS(
    "window.luma.read().then(s=>s.studio.playing&&s.studio.config.layers[0].path==='relay')",
  )
  await capture(w, dir, 'power-covers')
  await click('Xếp thứ tự Relay')
  await assertJS(
    "document.querySelectorAll('.relay-entry').length===12&&document.querySelectorAll('.relay-map b').length===12",
  )
  await run("document.querySelectorAll('.st-fan-select')[11].click()")
  await pause(300)
  await assertJS("document.querySelector('.relay-entry').textContent.includes('Dây 12')")
  await click('Đảo chiều LED 1')
  await pause(200)
  await assertJS('window.luma.read().then(s=>s.studio.config.layers[0].relay[0].reverse===true)')
  await capture(w, dir, 'relay-route')
  await click('Tuyến đã lưu')
  await run(
    `(()=>{const el=document.querySelector('[aria-label="Tên tuyến"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'Midnight Run');el.dispatchEvent(new Event('input',{bubbles:true}))})()`,
  )
  await pause()
  await click('Lưu tuyến')
  await assertJS("document.querySelector('.route-name').textContent.includes('Midnight Run')")
  await click('Tuyến đã lưu')
  await click('Đưa xuống 1')
  await pause(200)
  await assertJS("document.querySelectorAll('.relay-entry')[1].textContent.includes('Dây 12')")
  await click('Khôi phục Relay mặc định')
  await pause(200)
  await assertJS('window.luma.read().then(s=>!s.studio.config.layers[0].relay)')
  await click('Xong')
  await click('Xếp thứ tự Relay')
  await click('Tuyến đã lưu')
  await click('Mở tuyến Midnight Run')
  await assertJS("document.querySelectorAll('.route-book select').length===12")
  await capture(w, dir, 'route-library')
  await click('Áp dụng tuyến')
  await pause(250)
  await assertJS('window.luma.read().then(s=>s.studio.config.layers[0].relay[0].reverse===true)')
  await assertJS("document.querySelector('.relay-entry').textContent.includes('Dây 12')")
  await click('Tuyến đã lưu')
  await click('Xóa tuyến Midnight Run')
  await click('Xác nhận xóa')
  await assertJS("!document.querySelector('.route-name')")
  await click('Xong')
  for (let i = 0; i < 5; i++) await click('Hoàn tác cảnh')
  await click('Hoàn tác cảnh')
  await click('Dừng')
  await click('Ánh sáng')
  await click('Hoàn tác · Ctrl Z')
  await click('Hoàn tác · Ctrl Z')
  await assertJS(total + '===10')
  await click('Thiết bị')
  await click('Mẫu quạt mới')
  await click('Ánh sáng')
  w.setSize(960, 690)
  await pause(300)
  await capture(w, dir, 'compact')
  await assertJS('document.documentElement.scrollWidth<=innerWidth')
  await click('Tín hiệu')
  await capture(w, dir, 'signals-small')
  await assertJS(
    "document.querySelector('.inspector .scroll').scrollWidth<=document.querySelector('.inspector .scroll').clientWidth",
  )
  await click('Thiết bị')
  await click('Hiệu chỉnh thứ tự')
  await capture(w, dir, 'calibration-small')
  await assertJS("document.querySelector('.mapping-list').clientHeight>78")
  console.log('Signal routing, LED calibration, virtual blinking and JSON import/export OK')
  console.log('Designer virtual controls, templates, drag, undo, preview and both views OK')
}
