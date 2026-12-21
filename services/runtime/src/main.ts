import { app, BrowserWindow, ipcMain, session } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import { VirtualDevice } from '../../../drivers/virtual/src/index'
import { modules, titles, type AppId } from '../../../packages/device-sdk/src/index'

const check = process.argv.includes('--smoke')
const root = path.resolve(__dirname, '../../..')
const windows = new Map<AppId, BrowserWindow>()
const device = new VirtualDevice(require(path.join(root, 'services/runtime/luma.node')).renderFrame)
const target = process.argv.find((a) => a.startsWith('--app='))?.slice(6) as AppId
app.setPath('userData', path.join(root, '.cache', check ? 'smoke' : 'local'))
app.disableHardwareAcceleration()
app.commandLine.appendSwitch('disable-background-networking')
function broadcast() {
  const state = device.read()
  for (const w of windows.values()) if (!w.isDestroyed()) w.webContents.send('virtual:frame', state)
}
async function open(id: AppId) {
  if (!modules.includes(id)) throw Error('Unknown app')
  const current = windows.get(id)
  if (current) {
    if (current.isMinimized()) current.restore()
    current.focus()
    return current
  }
  const w = new BrowserWindow({
    width: 1160,
    height: 790,
    minWidth: 930,
    minHeight: 670,
    show: false,
    title: 'Luma ' + titles[id],
    backgroundColor: '#0e1016',
    autoHideMenuBar: true,
    webPreferences: {
      offscreen: check,
      backgroundThrottling: !check,
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  })
  windows.set(id, w)
  w.on('closed', () => windows.delete(id))
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', (e) => e.preventDefault())
  await w.loadFile(path.join(root, 'apps/hub/dist/index.html'), { hash: id })
  if (!check) w.show()
  return w
}
async function checkFan() {
  const tabs = document.querySelectorAll<HTMLButtonElement>('.tabs button')
  const inputs = document.querySelectorAll<HTMLInputElement>('.fans input')
  if (inputs.length !== 10 || tabs.length !== 3) return false
  for (const n of [1, 2, 0]) {
    tabs[n].click()
    for (let i = 0; i < 50 && !tabs[n].classList.contains('active'); i++)
      await new Promise((r) => setTimeout(r, 20))
    if (!tabs[n].classList.contains('active') || inputs[0].disabled || inputs[9].disabled !== (n !== 0))
      return false
  }
  return true
}
async function smoke() {
  const dir = path.join(root, '.cache', 'checks')
  fs.mkdirSync(dir, { recursive: true })
  for (const id of modules) {
    const w = await open(id)
    const result = await w.webContents.executeJavaScript(`(async()=>{
      for(let n=0;n<100;n++){
        const el=document.querySelector('[data-app]')
        if(el?.querySelector('section')) return [el.dataset.app,(await window.luma.read()).kind,document.documentElement.scrollWidth<=innerWidth]
        await new Promise(r=>setTimeout(r,50))
      }
    })()`)
    if (result?.[0] !== id || result[1] !== 'virtual' || !result[2])
      throw Error('Window check failed: ' + id + ' ' + JSON.stringify(result))
    // Wait for the renderer and compositor to finish the initial loading frame.
    await w.webContents.executeJavaScript(
      'document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))'
    )
    await new Promise((resolve) => setTimeout(resolve, 180))
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('No offscreen render: ' + id)), 10000)
      w.webContents.once('paint', (_e, _dirty, image) => {
        clearTimeout(timer)
        fs.writeFileSync(path.join(dir, id + '.png'), image.toPNG())
        resolve()
      })
      w.webContents.invalidate()
    })
    console.log(id, 'OK')
  }
  const rgb = windows.get('rgb')!,
    fan = windows.get('fan')!
  const actions = await fan.webContents.executeJavaScript('(' + checkFan.toString() + ')()')
  if (!actions) throw Error('PWM UI check failed')
  await rgb.webContents.executeJavaScript("window.luma.send({op:'pixel',port:2,index:119,color:0})")
  const ok = await fan.webContents.executeJavaScript('window.luma.read().then(s=>s.frame[2][119]===0)')
  if (!ok) throw Error('Shared state check failed')
  console.log('6 virtual windows + shared IPC OK')
  app.exit(0)
}
async function boot() {
  session.defaultSession.setPermissionRequestHandler((_web, _perm, cb) => cb(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  session.defaultSession.setDevicePermissionHandler(() => false)
  ipcMain.handle('virtual:read', () => device.read())
  ipcMain.handle('virtual:send', (_, command) => {
    device.run(command)
    broadcast()
  })
  ipcMain.handle('window:open', async (_, id) => {
    await open(id)
  })
  setInterval(() => {
    if (device.tick()) broadcast()
  }, 100)
  if (check) await smoke()
  else await open(modules.includes(target) ? target : 'hub')
}
app.on('window-all-closed', () => app.quit())
if (!check && !app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', (_e, argv) => {
    const id = argv.find((a) => a.startsWith('--app='))?.slice(6) as AppId
    void open(modules.includes(id) ? id : 'hub')
  })
  app
    .whenReady()
    .then(boot)
    .catch((e) => {
      console.error(e)
      app.exit(1)
    })
}
