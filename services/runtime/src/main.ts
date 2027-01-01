import { checkLCD } from './checkLCD'
import { renderSample } from './sample'
import { timeline } from '../../../packages/device-sdk/src/timeline'
import { preflight } from './preflight'
import { DeviceManager } from './deviceManager'
import { checkManager } from './checkManager'
import { checkStudio } from './checkStudio'
import { Player } from './player'
import {
  actions,
  parseConfig,
  presets,
  type Playback,
  type LightPoint,
  type StudioConfig,
} from '../../../packages/device-sdk/src/studio'
import { compile, parseLayout, unpack, capacities } from '../../../packages/device-sdk/src/compile'
import { checkEditor, capture } from './checkEditor'
import { app, BrowserWindow, ipcMain, session } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import { VirtualDevice } from '../../../drivers/virtual/src/index'
import { modules, titles, type AppId } from '../../../packages/device-sdk/src/index'

const check = process.argv.includes('--smoke')
const root = path.resolve(__dirname, '../../..')
const windows = new Map<AppId, BrowserWindow>()
const nativePath = path.join(root, 'services/runtime/luma.node')
const device = new VirtualDevice(require(nativePath).renderFrame)
const target = process.argv.find((a) => a.startsWith('--app='))?.slice(6) as AppId
const userData =
  app.isPackaged && !check
    ? path.join(path.dirname(process.execPath), 'Data')
    : path.join(root, '.cache', check ? 'smoke' : 'local')
fs.mkdirSync(userData, { recursive: true })
app.setPath('userData', userData)
app.disableHardwareAcceleration()
app.commandLine.appendSwitch('disable-background-networking')
const configPath = path.join(app.getPath('userData'), 'studio-v1.json')
function restoreConfig(): StudioConfig {
  try {
    return parseConfig(JSON.parse(fs.readFileSync(configPath, 'utf8')))
  } catch {
    return presets[0]
  }
}
let config = check ? presets[0] : restoreConfig()
let layout: LightPoint[] = []
let playback: Playback = { playing: false, active: false, time: 0, event: 'normal', progress: 0, fps: 0 }
// Preview ownership is scoped to the sender. Closing either window preserves the other.
const previews = new Map<number, { probe: boolean; frame: number[][] }>()
function updateOverlay(sender: number, frame: number[][] | null, probe = false) {
  if (frame !== null) {
    if (
      !Array.isArray(frame) ||
      frame.length !== capacities.length ||
      capacities.some(
        (n, i) =>
          !Array.isArray(frame[i]) ||
          frame[i].length !== n ||
          Array.from(frame[i]).some((v) => !Number.isInteger(v) || v < 0 || v > 0xffffff),
      )
    )
      throw Error('Invalid preview')
    previews.delete(sender)
    previews.set(sender, { probe, frame })
  } else previews.delete(sender)
  const entries = [...previews.values()]
  const current = entries.reverse().find((p) => p.probe) ?? entries[0]
  device.run({ op: 'preview', value: current?.frame ?? null })
}
let player: Player
function configure() {
  const program = compile(layout, config)
  player.configure(program.points, program.layers, program.duration, timeline(layout, config))
}
const manager = new DeviceManager()
const second = new DeviceManager()
const hubs = [manager, second]
function sourceRate() {
  const active = hubs.filter((h) => h.live)
  return active.length ? active.reduce((a, b) => (a.limit > b.limit ? a : b)).limit : manager.limit
}
let wake: NodeJS.Timeout | undefined
let wakeAt: number | null = null
function schedule(now: number) {
  const next =
    hubs
      .map((h) => h.nextWake(now))
      .filter((n): n is number => n !== null)
      .sort((a, b) => a - b)[0] ?? null
  if (next === wakeAt) return
  clearTimeout(wake)
  wakeAt = next
  if (next === null) return
  wake = setTimeout(
    () => {
      wakeAt = null
      hubs.forEach((h) => h.advance(performance.now()))
      broadcast()
    },
    Math.max(1, Math.ceil(next - now)),
  )
}
function snapshot(now = performance.now(), base = device.read()) {
  return {
    ...base,
    studio: { ...playback, config, overlay: previews.size > 0 },
    sourceRate: sourceRate(),
    second: second.status(now),
    manager: manager.status(now),
  }
}
function broadcast(frameOnly = false) {
  const now = performance.now()
  const base = device.read()
  hubs.forEach((h) => h.offer(base.frame, now))
  player.setRate(sourceRate())
  schedule(now)
  const state = snapshot(now, base)
  const summary = {
    ...state,
    second: { ...state.second, logs: [], received: null },
    manager: { ...state.manager, logs: [], received: null },
  }
  for (const [id, w] of windows) {
    if (!w.isDestroyed() && !w.webContents.isDestroyed() && (!frameOnly || !w.isMinimized()))
      w.webContents.send('virtual:frame', id === 'monitor' ? state : summary)
  }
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
    width: id === 'designer' || id === 'studio' ? 1440 : id === 'monitor' ? 1220 : 1160,
    height: id === 'designer' || id === 'studio' ? 860 : id === 'monitor' ? 875 : 790,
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
  const sender = w.webContents.id
  const release = () => {
    if (id === 'monitor' && hubs.some((h) => h.status(performance.now()).mode !== 'simulation')) {
      hubs.forEach((h) => h.close())
      broadcast()
    }
    if (previews.has(sender)) {
      updateOverlay(sender, null)
      broadcast()
    }
  }
  w.on('restore', () => broadcast())
  w.webContents.on('did-start-loading', release)
  w.webContents.on('render-process-gone', release)
  w.on('closed', () => {
    windows.delete(id)
    release()
  })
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
  await session.defaultSession.clearStorageData({ storages: ['localstorage'] })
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
    await capture(w, dir, id)
    if (id === 'designer') await checkEditor(w, dir)
    if (id === 'monitor') await checkManager(w, dir)
    if (id === 'studio') await checkStudio(w, dir, windows.get('monitor')!)
    console.log(id, 'OK')
  }
  // The Studio check closes Monitor to test release on window close.
  await open('monitor')
  await checkLCD(windows.get('display')!, windows.get('designer')!, Array.from(windows.values()), dir)
  const rgb = windows.get('rgb')!,
    fan = windows.get('fan')!
  const actions = await fan.webContents.executeJavaScript('(' + checkFan.toString() + ')()')
  if (!actions) throw Error('PWM UI check failed')
  await rgb.webContents.executeJavaScript("window.luma.send({op:'pixel',port:2,index:119,color:0})")
  const ok = await fan.webContents.executeJavaScript('window.luma.read().then(s=>s.frame[2][119]===0)')
  if (!ok) throw Error('Shared state check failed')
  console.log('7 virtual windows + shared IPC OK')
  app.exit(0)
}
async function boot() {
  session.defaultSession.setPermissionRequestHandler((_web, _perm, cb) => cb(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  session.defaultSession.setDevicePermissionHandler(() => false)
  player = new Player(nativePath, (rgb, state) => {
    const changed =
      playback.active !== state.active ||
      playback.playing !== state.playing ||
      playback.event !== state.event
    playback = state
    device.setStudio(state.active ? unpack(layout, rgb) : null)
    broadcast(!changed && state.playing)
  })
  configure()
  const samples = new Map<number, Uint32Array>()
  ipcMain.handle('virtual:sample', (event, id: number) => {
    if (!['studio', 'designer'].some((k) => windows.get(k as AppId)?.webContents === event.sender))
      throw Error('Studio only')
    if (!samples.has(id)) samples.set(id, renderSample(id, require(nativePath).renderScene))
    return samples.get(id)
  })
  ipcMain.handle('virtual:preflight', (event) => {
    if (event.sender !== windows.get('monitor')?.webContents) throw Error('Monitor only')
    return preflight()
  })
  ipcMain.handle('virtual:recording', (event, id) => {
    if (event.sender !== windows.get('monitor')?.webContents || (id !== 0 && id !== 1))
      throw Error('Invalid monitor request')
    return hubs[id].recording(id === 0 ? 'A' : 'B')
  })
  ipcMain.handle('virtual:read', () => snapshot())
  ipcMain.handle('virtual:send', (event, command) => {
    if (
      command?.op === 'preview' &&
      event.sender !== windows.get('designer')?.webContents &&
      event.sender !== windows.get('studio')?.webContents
    )
      throw Error('Editor only')
    const designer = event.sender === windows.get('designer')?.webContents
    const studio = event.sender === windows.get('studio')?.webContents
    if (command?.op === 'manager') {
      if (event.sender !== windows.get('monitor')?.webContents) throw Error('Monitor only')
      const index = command.hub ?? 0
      if (index !== 0 && index !== 1) throw Error('Unknown virtual hub')
      hubs[index].command(command, performance.now())
    } else if (command?.op === 'layout') {
      if (!designer && !studio) throw Error('Editor only')
      layout = parseLayout(command.value)
      configure()
    } else if (command?.op === 'studio') {
      if (!studio && !designer) throw Error('Studio only')
      const next = parseConfig(command.value)
      fs.writeFileSync(configPath + '.tmp', JSON.stringify(next), 'utf8')
      fs.renameSync(configPath + '.tmp', configPath)
      config = next
      configure()
      player.activate()
      playback = player.state()
    } else if (command?.op === 'transport') {
      if (
        (!studio && !designer) ||
        !actions.includes(command.action) ||
        (command.action === 'seek' &&
          (!Number.isFinite(command.time) || command.time < 0 || command.time > config.duration))
      )
        throw Error('Invalid Studio command')
      player.transport(command.action, command.action === 'seek' ? command.time : undefined)
      playback = player.state()
    } else if (command?.op === 'preview') {
      updateOverlay(event.sender.id, command.value, command.probe === true)
    } else {
      device.run(command)
    }
    broadcast()
  })
  ipcMain.handle('window:open', async (_, id) => {
    await open(id)
  })
  setInterval(() => {
    if (device.tick()) broadcast()
  }, 100)
  if (check) await smoke()
  else await open(modules.includes(target) ? target : 'designer')
}
app.on('before-quit', () => {
  clearTimeout(wake)
  hubs.forEach((h) => h.close())
  player?.close()
})
app.on('window-all-closed', () => app.quit())
if (!check && !app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', (_e, argv) => {
    const id = argv.find((a) => a.startsWith('--app='))?.slice(6) as AppId
    void open(modules.includes(id) ? id : 'designer')
  })
  app
    .whenReady()
    .then(boot)
    .catch((e) => {
      console.error(e)
      app.exit(1)
    })
}
