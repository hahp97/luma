import type { BrowserWindow } from 'electron'
import { setTimeout as wait } from 'node:timers/promises'
import fs from 'node:fs'
import path from 'node:path'
import { capture } from './checkEditor'

export async function checkStudio(w: BrowserWindow, dir: string, monitor: BrowserWindow) {
  const wc = w.webContents
  const run = (s: string) => wc.executeJavaScript(s)
  async function until(test: string) {
    for (let i = 0; i < 60; i++) {
      if (await run(test)) return
      await wait(100)
    }
    throw Error('Studio smoke: ' + test)
  }
  async function click(title: string) {
    const selector =
      "Array.from(document.querySelectorAll('button')).find(b=>b.title===" +
      JSON.stringify(title) +
      '||b.textContent.trim()===' +
      JSON.stringify(title) +
      ')'
    await until('!!' + selector)
    await run(selector + '.click()')
    await wait(130)
  }
  const status = (expr: string) => until('window.luma.read().then(s=>' + expr + ')')
  await until(
    "document.querySelectorAll('.st-fan-select').length===10 && document.querySelectorAll('.st-preset-card').length>=12",
  )
  await click('Fan Collection')
  await until("document.querySelectorAll('.fc-tile').length===25")
  await click('Chase Alt')
  await click('Yêu thích · Chase Alt')
  await click('★')
  await until("document.querySelectorAll('.fc-tile').length===1")
  await click('Fans')
  await wait(650)
  await capture(w, dir, 'fan-collection')
  await click('Tạm dừng mẫu')
  await click('Phát mẫu')
  await click('Cables')
  await until("document.querySelectorAll('.fc-tile').length===8")
  await click('Meteor Rain')
  await capture(w, dir, 'cable-presets')
  await click('Relay')
  await until("document.querySelectorAll('.fc-tile').length===3")
  await click('Relay Comet')
  await capture(w, dir, 'relay')
  await click('Tất cả')
  await until("document.querySelectorAll('.fc-tile').length===53")
  await click('Rotor')
  await click('Áp dụng')
  await status("s.studio.config.name==='Rotor' && s.studio.playing && s.manager.rate===24")
  await click('Effect Designer')
  await click('Về đầu')
  await click('Thêm mốc')
  await status(
    's.studio.config.layers[0].track?.keys.length===1&&!s.studio.config.layers[0].track.keys[0].gradient',
  )
  await click('Xóa mốc')
  await status('s.studio.config.layers[0].track.keys.length===0')
  await click('Thêm lớp gradient')
  await status('s.studio.config.layers.at(-1).gradient?.length===2')
  await click('Về đầu')
  await click('Thêm điểm màu')
  await until("document.querySelectorAll('.fx-stop').length===5")
  await click('Thêm mốc')
  await status('s.studio.config.layers.at(-1).track?.keys.length===1')
  await run("window.luma.send({op:'transport',action:'seek',time:10})")
  await wait(200)
  await click('Thêm mốc')
  await click('Ember')
  await status("s.studio.config.layers.at(-1).track?.keys[1]?.colorA==='#37094d'")
  await capture(w, dir, 'effect-designer')
  await click('Mốc 0.00 s')
  await until("document.querySelectorAll('.fx-stop').length===5")
  await click('Effect Designer')
  await run(
    "Array.from(document.querySelectorAll('.st-preset-card')).find(b=>b.querySelector('strong').textContent==='Rotor').click()",
  )
  await status("s.studio.config.layers.length===1&&s.studio.config.name==='Rotor'")
  await click('Timeline')
  await click('Về đầu')
  await click('+ Thêm mốc')
  await status('s.studio.config.layers[0].track.keys.length===1')
  await run("window.luma.send({op:'transport',action:'seek',time:10})")
  await click('+ Thêm mốc')
  await status('s.studio.config.layers[0].track.keys.length===2')
  await capture(w, dir, 'tracks')
  await click('Timeline')
  await run("document.querySelectorAll('.st-preset-card')[3].click()")
  await status("s.studio.config.name==='Polar Night' && s.studio.playing&&s.studio.time>0.6")
  await capture(w, dir, 'studio-aurora')
  const control = (action: string) =>
    monitor.webContents.executeJavaScript(
      "window.luma.send({op:'manager',action:" + JSON.stringify(action) + '})',
    )
  await control('clear')
  await control('standby')
  await control('claim')
  await wait(1350)
  await status(
    "s.manager.owner==='luma' && s.manager.fps>0 && s.manager.fps<=24 && s.manager.received[1].some(Boolean)",
  )
  await capture(monitor, dir, 'hub-live')
  const inspect = (js: string) => monitor.webContents.executeJavaScript(js)
  await inspect(
    "Array.from(document.querySelectorAll('.lab button')).find(b=>b.textContent==='Packet Lab').click()",
  )
  await wait(500)
  await inspect("document.querySelectorAll('.pk-rows button')[85].click()")
  await wait(120)
  if (
    !(await inspect(
      "document.querySelectorAll('.pk-rows button').length===280&&document.querySelectorAll('.pk-detail .selected').length===3&&document.querySelector('.pk-detail').textContent.includes('263')",
    ))
  )
    throw Error('RGB offset failed')
  await capture(monitor, dir, 'packet-lab')
  await inspect(
    `(async()=>{const r=await window.luma.recording(0),el=document.querySelector('.packets input[type=file]'),dt=new DataTransfer();dt.items.add(new File([JSON.stringify(r)],'test.json'));el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}))})()`,
  )
  await wait(180)
  await inspect("document.querySelector('.pk-controls button').click()")
  await wait(300)
  if (
    !(await inspect(
      "document.querySelector('.pk-source span').textContent.includes('test.json')&&Number(document.querySelector('.pk-controls input').value)>0",
    ))
  )
    throw Error('Replay failed')
  await inspect("document.querySelector('.pk-top button:last-child').click()")
  console.log('Offline capture, LED offsets, file import and playback OK')
  monitor.close()
  await status("s.manager.owner==='none' && s.manager.mode==='simulation' && s.studio.playing")
  await click('Tín hiệu')
  await click('Nháy thử')
  await status('s.studio.overlay&&s.studio.playing')
  await click('Dừng dò')
  await status('!s.studio.overlay&&s.studio.playing&&s.frame[1].some(Boolean)')
  await click('Ánh sáng')
  await until("document.querySelectorAll('.instance').length===10")
  await status("s.studio.active&&s.studio.config.name==='Polar Night'")
  await click('Studio')
  await until("document.querySelectorAll('.st-preset-card').length>=12")
  await run("document.querySelectorAll('.st-preset-card')[1].click()")
  await status(
    "s.studio.config.name==='Hyperdrive' && s.studio.playing && s.studio.time>0.2 && s.frame[3].every(v=>!v) && s.frame[0].some(Boolean)",
  )
  await click('Tạm dừng')
  await status('!s.studio.playing && s.studio.active')
  await capture(w, dir, 'studio-chase')
  await click('Chọn từng LED')
  await run(
    "document.querySelector('.st-fan [data-led]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))",
  )
  await status("s.studio.config.layers.at(-1).target.startsWith('led:')")
  await click('Hoàn tác cảnh')
  await status("s.studio.config.layers.at(-1).target==='all'")
  await click('Chọn từng LED')
  await click('Thêm lớp')
  await status('s.studio.config.layers.length===3')
  await click('Hoàn tác cảnh')
  await status('s.studio.config.layers.length===2')
  await click('Lưu cảnh')
  await until("JSON.parse(localStorage.getItem('luma.studio.scenes.1'))?.length===1")
  await click('Thư viện cảnh')
  const file = path.join(dir, 'hyperdrive.luma-scene.json')
  const download = new Promise<boolean>((resolve) => {
    const timeout = setTimeout(() => resolve(false), 8000)
    wc.session.once('will-download', (_, item) => {
      item.setSavePath(file)
      item.once('done', (_, status) => {
        clearTimeout(timeout)
        resolve(status === 'completed')
      })
    })
  })
  await click('Xuất JSON')
  if (!(await download)) throw Error('Scene export failed')
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (raw.format !== 'luma.studio' || raw.config.layers.length !== 2)
    throw Error('Scene export changed content')
  raw.config.name = 'Reimport'
  await run(
    "(()=>{const el=document.querySelector('.st-dialog input[type=file]'),dt=new DataTransfer();dt.items.add(new File([" +
      JSON.stringify(JSON.stringify(raw)) +
      "],'scene.json',{type:'application/json'}));el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}))})()",
  )
  await until("!!document.querySelector('.st-dialog .prime')")
  await run("document.querySelector('.st-dialog .prime').click()")
  await status("s.studio.config.name==='Reimport' && s.studio.playing")
  await click('Bật PC')
  await status("s.studio.event==='boot'&&s.studio.progress>0.08")
  await capture(w, dir, 'studio-boot')
  await click('Ngủ')
  await status("s.studio.event==='sleep'")
  await click('Tắt PC')
  await status("s.studio.event==='off'&&!s.studio.playing&&s.frame.flat().every(v=>!v)")
  await click('Đánh thức')
  await status("s.studio.event==='wake'&&s.studio.progress>0")
  await status("s.studio.event==='normal'&&s.studio.playing&&s.frame.flat().some(Boolean)")
  await click('Thư viện cảnh')
  const afterglow = fs.readFileSync(path.join(__dirname, '../../../docs/Afterglow.luma-scene.json'), 'utf8')
  await run(
    `(()=>{const el=document.querySelector('.st-dialog input[type=file]'),dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(afterglow)}],'Afterglow.json',{type:'application/json'}));el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}))})()`,
  )
  await until("!!document.querySelector('.st-dialog .prime')")
  await run("document.querySelector('.st-dialog .prime').click()")
  await status(
    "s.studio.config.name==='Afterglow'&&s.studio.config.layers[0].track.keys.length===3&&s.studio.playing",
  )
  await click('Effect Designer')
  await click('Sửa Horizon')
  await click('Mốc 8.00 s')
  await until("document.querySelector('.fx-editor strong')?.textContent.includes('8.00')")
  await capture(w, dir, 'afterglow')
  await click('Effect Designer')
  await click('Thư viện cảnh')
  const example = fs.readFileSync(path.join(__dirname, '../../../docs/first-light.luma-scene.json'), 'utf8')
  await run(
    "(()=>{const el=document.querySelector('.st-dialog input[type=file]'),dt=new DataTransfer();dt.items.add(new File([" +
      JSON.stringify(example) +
      "],'first-light.json',{type:'application/json'}));el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}))})()",
  )
  await until("!!document.querySelector('.st-dialog .prime')")
  await run("document.querySelector('.st-dialog .prime').click()")
  await status("s.studio.config.name==='First Light'&&s.studio.playing")
  await click('Timeline')
  await click('Bật PC')
  await status("s.studio.event==='boot'&&s.studio.progress>0.31&&s.frame.flat().some(Boolean)")
  await capture(w, dir, 'first-light')
  await click('LED View')
  w.setSize(960, 690)
  await wait(350)
  await capture(w, dir, 'studio-small')
  await until('document.documentElement.scrollWidth<=innerWidth')
  await click('Dừng')
  await status('!s.studio.active && s.frame[3].some(Boolean)')
  console.log('Studio presets, layers, JSON, boot, sleep, shutdown, wake and release OK')
}
