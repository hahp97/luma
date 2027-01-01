import type { BrowserWindow } from 'electron'
import { setTimeout as wait } from 'node:timers/promises'
import { capture } from './checkEditor'

export async function checkManager(w: BrowserWindow, dir: string) {
  const run = (js: string) => w.webContents.executeJavaScript(js)
  async function check(expr: string) {
    for (let n = 0; n < 50; n++) {
      if (await run('window.luma.read().then(({manager:m})=>' + expr + ')')) return
      await wait(60)
    }
    throw Error('Manager smoke: ' + expr)
  }
  async function click(name: string) {
    const key = JSON.stringify(name)
    const hit = await run(
      "(()=>{const b=[...document.querySelectorAll('.lab button')].find(b=>b.title===" +
        key +
        '||b.textContent.trim()===' +
        key +
        ');if(!b||b.disabled)return false;b.click();return true})()',
    )
    if (!hit) throw Error('Missing manager control ' + name)
    await wait(130)
  }
  await check("m.mode==='simulation'&&m.rate===24&&m.bytes===0")
  await run("document.querySelector('.rehearsal summary').click()")
  for (const stage of ['identified', 'claimed', 'static', '12', '18', '24', 'lost', 'idle']) {
    const action = stage === 'idle' ? 'reset' : stage === 'lost' ? 'loss' : 'next'
    await run(`document.querySelector('[data-drill="${action}"]').click()`)
    await check(
      `document.querySelector('.rehearsal').dataset.stage==='${stage}'&&m.bytes===0&&m.mode==='simulation'`,
    )
    if (stage === '24') await capture(w, dir, 'rehearsal')
  }
  await run("document.querySelector('.rehearsal summary').click()")
  await click('Kiểm tra giao thức')
  await check(
    "document.querySelectorAll('.offline-results div').length===7&& !document.querySelector('.offline-results').textContent.includes('✕')&&m.bytes===0",
  )
  await click('Thu gọn')
  await click('Chuyển sang chờ')
  await click('Mở app hãng ảo')
  await click('Nhận quyền LED')
  await check("m.owner==='vendor'&&m.frames===0&&m.lastIssue.includes('bận')")
  await capture(w, dir, 'hub-busy')
  await click('Thoát app hãng ảo')
  await check("m.owner==='none'&&m.mode==='standby'")
  await click('Nhận quyền LED')
  await check("m.owner==='luma'&&m.frames===1&&m.bytes===883&&m.received.flat().length===280")
  await click('Mở app hãng ảo')
  await check("m.owner==='luma'&&m.lastIssue.includes('từ chối')")
  await click('Timeout')
  await check('m.waiting')
  await check("m.owner==='none'&&m.mode==='standby'&&m.errors===1")
  await click('Nhận quyền LED')
  await click('Sai gói')
  await check("m.owner==='none'&&m.errors===2")
  await click('Nhận quyền LED')
  await click('Luma lỗi')
  await check("m.owner==='none'&&m.errors===3")
  await click('Nhận quyền LED')
  await click('Rút hub ảo')
  await check('!m.online&&m.errors===4&&m.received===null')
  await click('Cắm lại hub ảo')
  await check("m.online&&m.owner==='none'")
  await click('12')
  await check('m.rate===12')
  await click('24')
  await click('Nhận quyền LED')
  await check("m.rate===24&&m.owner==='luma'")
  await click('Hub B')
  await click('Kiểm tra giao thức')
  await check(
    "document.querySelectorAll('.offline-results div').length===7&& !document.querySelector('.offline-results').textContent.includes('✕')&&m.owner==='luma'&&m.bytes>0",
  )
  await click('Thu gọn')
  await click('Chuyển sang chờ')
  await click('Nhận quyền LED')
  await run("window.luma.send({op:'manager',hub:1,action:'delay',value:50})")
  await check("m.owner==='luma'")
  if (!(await run("window.luma.read().then(s=>s.second.owner==='luma'&&s.second.delay===50)")))
    throw Error('Second receiver missing')
  await capture(w, dir, 'lab-dual')
  await click('Nhả quyền')
  await click('Về mô phỏng')
  await click('Hub A')
  await capture(w, dir, 'hub-connected')
  w.setSize(960, 690)
  await wait(160)
  await check('document.documentElement.scrollWidth<=innerWidth')
  await capture(w, dir, 'hub-mini')
  w.setSize(1220, 875)
  await click('Nhả quyền')
  await click('Về mô phỏng')
  await check("m.mode==='simulation'&&m.owner==='none'")
  console.log('Virtual hub exclusivity, faults, reconnect, rate and release OK')
}
